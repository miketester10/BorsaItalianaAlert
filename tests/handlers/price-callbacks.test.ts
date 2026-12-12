import { beforeEach, describe, expect, mock, test } from "bun:test";
import type { Bot } from "gramio";
import { currentPriceFromComandoPrezzo, currentPriceFromCallbackAlertsAttivi } from "../../src/handlers/bot/04-callbacks-data";
import { createNotFoundResponse } from "../fixtures/borsa-italiana-response";
import { getPriceByIsin, handleError, registerCommandMocks, resetSharedMocks } from "../helpers/shared-mocks";

registerCommandMocks();
const { setupCallbacks } = await import("../../src/handlers/bot/03-callbacks-helper");

const createContext = () => ({
  from: { id: 123 },
  queryData: { isin: "IT0005518128", alertId: "a".repeat(24) },
  editText: mock(async (..._args: unknown[]) => {}),
  answer: mock(async () => {}),
});

// Acquisisce i callback registrati dal bot senza connettersi a Telegram.
type Callback = (ctx: ReturnType<typeof createContext>) => Promise<unknown>;
const callbacks = new Map<unknown, Callback>();
setupCallbacks({
  callbackQuery: (data: unknown, handler: Callback) => callbacks.set(data, handler),
} as unknown as Bot);

for (const [command, data] of [
  ["/prezzo", currentPriceFromComandoPrezzo],
  ["/alerts_attivi", currentPriceFromCallbackAlertsAttivi],
] as const) {
  describe(`Aggiornamento prezzo da ${command}`, () => {
    const callback = callbacks.get(data);
    if (!callback) throw new Error(`Callback mancante per ${command}`);

    beforeEach(resetSharedMocks);

    test("se la richiesta fallisce non passa undefined a editText", async () => {
      const ctx = createContext();
      const error = new Error("Errore API");
      getPriceByIsin.mockRejectedValueOnce(error);

      await callback(ctx);

      expect(handleError).toHaveBeenCalledWith(error, ctx);
      expect(ctx.editText).not.toHaveBeenCalled();
    });

    test("aggiorna il prezzo e risponde una sola volta", async () => {
      const ctx = createContext();

      await callback(ctx);

      expect(ctx.editText).toHaveBeenCalledTimes(1);
      expect(String(ctx.editText.mock.calls[0]?.[0])).toContain("Prezzo: 100€");
      expect(ctx.answer).toHaveBeenCalledTimes(1);
    });

    test("se l'ISIN non è trovato modifica il testo una sola volta e mantiene la tastiera", async () => {
      const ctx = createContext();
      getPriceByIsin.mockResolvedValueOnce(createNotFoundResponse());

      await callback(ctx);

      expect(ctx.editText).toHaveBeenCalledTimes(1);
      expect(String(ctx.editText.mock.calls[0]?.[0])).toContain("ISIN non valido o non trovato");
      expect(ctx.editText.mock.calls[0]?.[1]).toHaveProperty("reply_markup");
      expect(ctx.answer).toHaveBeenCalledTimes(1);
    });
  });
}
