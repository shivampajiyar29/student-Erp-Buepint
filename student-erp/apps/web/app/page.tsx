import { headers } from "next/headers";
import Portal from "./portal";
export default async function Page() {
  const host = (await headers()).get("host");
  return (
    <Portal
      school={host === "lotus.localhost:8443" ? "Lotus School" : "River School"}
    />
  );
}
