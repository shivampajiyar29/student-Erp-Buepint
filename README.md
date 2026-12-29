# student-Erp-Buepint

Vidya School ERP demo

[Public interactive demo](https://vidya-school-erp-demo-7p5r.sg-studios-7351.chatgpt.site/)

A standalone browser demo for school presentations. All student records are fictional. Role switching, consent, attendance, payments and approvals are simulations. No backend or real authentication is included. Do not enter personal information.

## Run

From this directory, run `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist` and open http://127.0.0.1:8080/.

Choose **Customize school** to preview a name, logo and colour theme. Branding stays in that browser's local storage. Choose **Restore defaults** and **Save changes** between presentations. Sample records reset on reload.

## Test

Use Node.js 22 or newer and run `node --test checks.cjs`. No package installation is needed. Tests use a simulated DOM.

## Credits

Lucide icon license information is in dist/lucide-license.txt.
