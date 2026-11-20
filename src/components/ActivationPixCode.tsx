import { QRCodeSVG } from "qrcode.react";

export function ActivationPixCode({ code, title = "QR Code Pix" }: { code: string; title?: string }) {
  return <div className="flex justify-center"><div className="pix-qr"><QRCodeSVG value={code} size={196} bgColor="var(--pix-paper)" fgColor="var(--pix-ink)" marginSize={2} title={title} /></div></div>;
}