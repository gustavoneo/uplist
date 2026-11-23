import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_MESSAGES, type MessageOption } from "@/lib/whatsapp-messages";
import { WhatsappMessageSettings } from "./WhatsappMessageSettings";
import { BillingReminderButton } from "./BillingReminderButton";

const store = vi.hoisted(() => ({ value: [] as MessageOption[], save: vi.fn() }));
vi.mock("@/hooks/use-cloud-store", () => ({ useCloudStore: () => [store.value, store.save, true, async () => store.value] }));
beforeEach(() => { store.value = DEFAULT_MESSAGES.map((m) => ({ ...m })); store.save.mockImplementation((value: MessageOption[]) => { store.value = value; return Promise.resolve(true); }); });
afterEach(cleanup);

describe("WhatsApp message settings and chooser", () => {
  it("saves a custom message and reopens it for the registered client", async () => {
    const editor = render(<WhatsappMessageSettings />);
    fireEvent.change(screen.getByLabelText("Texto de Mensagem ao cliente"), { target: { value: "Atendimento para {nome}" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar mensagens" }));
    expect(store.save).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ id: "general", text: "Atendimento para {nome}" })]));
    editor.unmount();
    render(<BillingReminderButton account={{ name: "Ana", phone: "(11)99999-8888", validUntil: null, status: "active" }} />);
    fireEvent.click(screen.getByRole("button", { name: "WhatsApp" }));
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Texto da mensagem" })).toHaveValue("Atendimento para Ana"));
    expect(screen.getByRole("link", { name: "Abrir WhatsApp" })).toHaveAttribute("href", "https://wa.me/5511999998888?text=Atendimento%20para%20Ana");
    fireEvent.change(screen.getByRole("textbox", { name: "Texto da mensagem" }), { target: { value: "Outra mensagem" } });
    expect(screen.getByRole("link", { name: "Abrir WhatsApp" })).toHaveAttribute("href", "https://wa.me/5511999998888?text=Outra%20mensagem");
  });
  it("keeps the action available for pending clients with a phone", () => {
    render(<BillingReminderButton account={{ phone: "(11)99999-8888", validUntil: null, status: "pending" }} />);
    expect(screen.getByRole("button", { name: "WhatsApp" })).toBeEnabled();
  });
});