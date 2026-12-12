import { beforeEach, describe, expect, mock, test } from "bun:test";

import { AxiosError, type AxiosResponse } from "axios";

import { TelegramError } from "gramio";

import type { MyCallbackQueryContext, MyMessageContext } from "../../src/types/custom-context.type";

import type { BorsaItalianaHttpErrorResponse } from "../../src/interfaces/borsa-italiana-http-error.interface";

// Teniamo separati gli errori per verificare i fallimenti di reply e del toast.
const silentLog = mock((): unknown => ({}));
const logError = mock((_message: string): void => {});

mock.module("../../src/logger/logger", () => ({
  logger: { info: silentLog, warn: silentLog, error: logError, debug: silentLog },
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
    logError.mockClear();
  });

  test("in un callback mostra solo il toast e non sovrascrive il messaggio per Unknown Error", async () => {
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

  test("in un callback mostra solo il toast e non sovrascrive il messaggio per AxiosError", async () => {
    const axiosError = new AxiosError("Errore API", undefined, undefined, undefined, {
      data: { message: "Errore API Borsa Italiana" },
      status: 500,
    } as unknown as AxiosResponse<BorsaItalianaHttpErrorResponse>);

    await errorHandler(axiosError, createCallbackContext());

    expect(answerCallbackQuery).toHaveBeenCalledTimes(1);
    expect(answerCallbackQuery).toHaveBeenCalledWith({
      text: "❌ Si è verificato un errore. Riprova più tardi.",
    });
    expect(editText).not.toHaveBeenCalled();
  });

  test("in un callback non mostra niente se il messaggio non è stato modificato (Bad Request: message is not modified)", async () => {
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

  test("se ctx.answerCallbackQuery({ text: defaultErrorText }) fallisce, registra l'errore senza rilanciarlo né modificare il messaggio", async () => {
    const toastError = new Error("Toast fallito");
    answerCallbackQuery.mockImplementationOnce(async () => {
      throw toastError;
    });

    await errorHandler(new Error("Errore simulato"), createCallbackContext());

    expect(answerCallbackQuery).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith(expect.stringContaining(toastError.message));
    expect(editText).not.toHaveBeenCalled();
  });

  test("in un comando testuale invia l'errore generico con reply", async () => {
    await errorHandler(new Error("Errore simulato"), createMessageContext());

    expect(reply).toHaveBeenCalledTimes(1);
    expect(String(reply.mock.calls[0]?.[0])).toContain("Si è verificato un errore");
    expect(answerCallbackQuery).not.toHaveBeenCalled();
  });

  test("se ctx.reply() fallisce, registra l'errore senza rilanciarlo né mostrare un toast", async () => {
    const replyError = new Error("Invio della risposta fallito");
    reply.mockImplementationOnce(async () => {
      throw replyError;
    });

    await errorHandler(new Error("Errore simulato"), createMessageContext());

    expect(reply).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith(expect.stringContaining(replyError.message));
    expect(answerCallbackQuery).not.toHaveBeenCalled();
  });
});
