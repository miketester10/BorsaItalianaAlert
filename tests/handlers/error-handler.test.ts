import { beforeEach, describe, expect, mock, test } from "bun:test";

import { AxiosError, type AxiosResponse } from "axios";

import { TelegramError } from "gramio";

import type { MyCallbackQueryContext, MyMessageContext } from "../../src/types/custom-context.type";

import type { BorsaItalianaHttpErrorResponse } from "../../src/interfaces/borsa-italiana-http-error.interface";

// Silenzia i log nei test, come in shared-mocks: mai asseriti, solo per non sporcare l'output.
const silentLog = mock((): unknown => ({}));

mock.module("../../src/logger/logger", () => ({
  logger: { info: silentLog, warn: silentLog, error: silentLog, debug: silentLog },
}));

// Import dinamico: il mock del logger deve essere registrato prima del modulo testato.
// Non usare registerCommandMocks() da shared-mocks: mocka proprio errorHandler,
// quindi testeremmo il mock e non il codice vero.
const { errorHandler } = await import("../../src/handlers/error/error-handler");

// Simula i tre metodi Telegram usati da errorHandler.
const answerCallbackQuery = mock(async (..._args: unknown[]): Promise<void> => {});
const editText = mock(async (..._args: unknown[]): Promise<void> => {});
const reply = mock(async (..._args: unknown[]): Promise<void> => {});

// Contesto callback: SENZA `reply`, altrimenti `isCallbackContext` lo scambierebbe
// per un contesto messaggio. `editText` c'è apposta per provare che non viene chiamato.
const createCallbackContext = (): MyCallbackQueryContext =>
  ({ from: { id: 123 }, answerCallbackQuery, editText }) as unknown as MyCallbackQueryContext;

// Contesto messaggio: CON `reply`. `answerCallbackQuery` c'è solo per provare che non viene chiamata.
const createMessageContext = (): MyMessageContext =>
  ({ from: { id: 123 }, reply, answerCallbackQuery }) as unknown as MyMessageContext;

describe("errorHandler", () => {
  beforeEach(() => {
    answerCallbackQuery.mockClear();
    editText.mockClear();
    reply.mockClear();
    silentLog.mockClear();
  });

  test("in un callback mostra solo il toast e non sovrascrive il messaggio", async () => {
    await errorHandler(
      new Error("ECONNRESET: The socket connection was closed unexpectedly."),
      createCallbackContext(),
    );

    expect(answerCallbackQuery).toHaveBeenCalledTimes(1);
    expect(answerCallbackQuery).toHaveBeenCalledWith({
      text: "❌ Si è verificato un errore. Riprova più tardi.",
    });
    expect(editText).not.toHaveBeenCalled();
  });

  test("in un callback mostra il toast anche per un AxiosError", async () => {
    const axiosError = new AxiosError(
      "Errore API",
      undefined,
      undefined,
      undefined,
      {
        data: { message: "Errore API Borsa Italiana" },
        status: 500,
      } as unknown as AxiosResponse<BorsaItalianaHttpErrorResponse>,
    );

    await errorHandler(axiosError, createCallbackContext());

    expect(answerCallbackQuery).toHaveBeenCalledTimes(1);
    expect(editText).not.toHaveBeenCalled();
  });

  test("in un comando testuale invia l'errore generico con reply", async () => {
    await errorHandler(new Error("Errore simulato"), createMessageContext());

    expect(reply).toHaveBeenCalledTimes(1);
    expect(String(reply.mock.calls[0]?.[0])).toContain("Si è verificato un errore");
    expect(answerCallbackQuery).not.toHaveBeenCalled();
  });

  test("in un callback non mostra niente se il messaggio non è modificato", async () => {
    const notModifiedError = new TelegramError(
      {
        ok: false,
        error_code: 400,
        description: "Bad Request: message is not modified",
      },
      "editMessageText",
      { chat_id: 123, message_id: 1, text: "test" },
    );

    await errorHandler(notModifiedError, createCallbackContext());

    expect(answerCallbackQuery).toHaveBeenCalledTimes(1);
    expect(answerCallbackQuery).toHaveBeenCalledWith();
    expect(editText).not.toHaveBeenCalled();
  });

  test("in un callback non rilancia se il toast fallisce", async () => {
    answerCallbackQuery.mockImplementationOnce(async () => {
      throw new Error("Toast fallito");
    });

    await errorHandler(new Error("Errore simulato"), createCallbackContext());

    expect(editText).not.toHaveBeenCalled();
  });
});
