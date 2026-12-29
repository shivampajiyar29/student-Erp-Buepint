import { connect } from "node:net";
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import sharp from "sharp";
import { PDFDocument } from "pdf-lib";
import { z } from "zod";
import { Tx, seal, open, digest, random } from "./core";
import { check, limit } from "./session";
const Bucket = "vidya-private";
function store() {
  const e = process.env;
  return new S3Client({
    region: "us-east-1",
    endpoint: z.url().parse(e.STORE_URL),
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
    maxAttempts: 1,
    credentials: {
      accessKeyId: z.string().min(8).parse(e.STORE_ID),
      secretAccessKey: z.string().min(20).parse(e.STORE_SECRET),
    },
  });
}
export async function scan(data: Buffer) {
  const host = z.string().min(1).parse(process.env.SCAN_HOST);
  const reply = await new Promise<string>((ok, fail) => {
    const socket = connect(3310, host);
    let response = "";
    const timeout = setTimeout(
      () => socket.destroy(new Error("scanner timeout")),
      4000,
    );
    socket.on("connect", () => {
      const length = Buffer.alloc(4);
      length.writeUInt32BE(data.length);
      socket.write(
        Buffer.concat([
          Buffer.from("zINSTREAM\0"),
          length,
          data,
          Buffer.alloc(4),
        ]),
      );
    });
    socket.on("data", (v) => {
      response += v.toString();
      if (response.includes("\0")) {
        ok(response);
        socket.destroy();
      }
    });
    socket.on("error", fail);
    socket.on("close", () => {
      clearTimeout(timeout);
      fail(Error("scanner closed"));
    });
  });
  if (reply.endsWith(" FOUND\0")) check(false, 422);
  check(reply === "stream: OK\0", 503);
}
export async function upload(
  tx: Tx,
  school: string,
  uid: string,
  application: string,
  body: unknown,
) {
  await limit("files:" + school + uid, 12, 60);
  const { name, mime, data } = z
    .strictObject({
      name: z
        .string()
        .max(100)
        .regex(/^[\p{L}\p{N}_ -]+\.(png|jpg|jpeg|pdf)$/iu),
      mime: z.enum(["image/jpeg", "image/png", "application/pdf"]),
      data: z.base64().max(6990508),
    })
    .parse(body);
  const bytes = Buffer.from(data, "base64");
  check(bytes.length > 8 && bytes.length <= 5242880, 413);
  check((await tx.evidence.count({ where: { application } })) < 8, 409);
  await scan(bytes);
  try {
    if (mime === "application/pdf") {
      if (
        !/\.pdf$/i.test(name) ||
        bytes.subarray(0, 5).toString() !== "%PDF-" ||
        !bytes.subarray(-128).toString().trim().endsWith("%%EOF")
      )
        throw Error();
      const pdf = await PDFDocument.load(bytes, { throwOnInvalidObject: true });
      if (
        pdf.getPageCount() > 30 ||
        !pdf.getPageCount() ||
        pdf.context
          .enumerateIndirectObjects()
          .some(([, v]) =>
            /\/(JavaScript|JS|Launch|EmbeddedFile|OpenAction|AA|RichMedia)\b/.test(
              v.toString(),
            ),
          )
      )
        throw Error();
    } else {
      const image = sharp(bytes, {
        limitInputPixels: 16000000,
        failOn: "warning",
      });
      const meta = await image.metadata();
      if (
        "image/" + meta.format !== mime ||
        (meta.pages && meta.pages > 1) ||
        !(meta.format === "png" ? /\.png$/i : /\.jpe?g$/i).test(name)
      )
        throw Error();
      await image.resize(64).toBuffer();
    }
  } catch {
    check(false, 422);
  }
  const objectKey = school + "/" + random();
  const encrypted = seal(data, objectKey);
  await store().send(
    new PutObjectCommand({
      Bucket,
      Key: objectKey,
      Body: encrypted,
      ContentType: "application/octet-stream",
    }),
    { abortSignal: AbortSignal.timeout(3000) },
  );
  const row = await tx.evidence.create({
    data: {
      institution_id: school,
      application,
      uploader: uid,
      objectKey,
      mime,
      size: bytes.length,
      checksum: digest(data),
    },
  });
  return { id: row.id };
}
export async function download(
  tx: Tx,
  school: string,
  id: string,
  application: string,
) {
  const file = await tx.evidence.findFirst({ where: { id, application } });
  check(file && file.objectKey.startsWith(school + "/"), 404);
  const response = await store().send(
    new GetObjectCommand({ Bucket, Key: file.objectKey }),
    { abortSignal: AbortSignal.timeout(3000) },
  );
  check(
    response.Body &&
      response.ContentLength &&
      response.ContentLength < 10000000,
    503,
  );
  const data = open(await response.Body.transformToString(), file.objectKey);
  check(digest(data) === file.checksum, 503);
  return { mime: file.mime, data };
}
