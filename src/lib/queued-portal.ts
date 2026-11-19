import { portalAction, type PortalInput, type PortalResult } from "@/lib/portal.functions";
import { getDriver, needsCaptchaPerSave } from "@/lib/portal-drivers";
import { portalQueue } from "@/lib/portal-queue";
import { solveCaptcha } from "@/lib/captcha.functions";
import { captchaPng } from "@/lib/captcha-image";

const run = (data: PortalInput) => portalQueue.run(getDriver(data.appId)?.host ?? data.appId, () => portalAction({ data }));

/** All browser portal calls share the same host-aware queue, including batch operations. */
export async function queuedPortalAction(input: { data: PortalInput }): Promise<PortalResult> {
  const data = input.data;
  if (data.action !== "save" || data.captcha || !needsCaptchaPerSave(data.appId)) return run(data);
  // KING 4K asks for a new code on every send. Only unread codes are retried; the send itself runs once.
  for (let i = 0; i < 4; i++) {
    const cap = await run({ appId: data.appId, mac: data.mac, action: "captcha" });
    if (!cap.ok || !cap.svg) return cap.ok ? { ok: false, error: "O portal não devolveu a verificação." } : cap;
    const solved = await solveCaptcha({ data: { image: await captchaPng(cap.svg) } }).catch(() => ({ ok: false, code: "" }));
    if (!solved.ok || !solved.code) continue;
    return run({ ...data, captcha: solved.code, captchaToken: cap.captchaToken ?? "", cookie: cap.cookie ?? "" });
  }
  return { ok: false, error: "Não consegui ler o código de verificação do portal. Nenhuma lista foi enviada; tente novamente." };
}
