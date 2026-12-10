import { AxiosError } from "axios";
import { BorsaItalianaHttpErrorResponse } from "../../interfaces/borsa-italiana-http-error.interface";
import { logger } from "../../logger/logger";
import { code, format, TelegramError } from "gramio";
import { isCallbackContext, MyCallbackQueryContext, MyMessageContext } from "../../types/custom-context.type";

export const errorHandler = async (
  error: unknown,
  ctx: MyMessageContext | MyCallbackQueryContext,
): Promise<void> => {
  // Testo unico dell'errore generico, riusato sia nel messaggio inviato con
  // `reply` sia nel toast dei callback: `defaultErrorMessage` è un
  // `FormattableString` e non si può passare direttamente a `answerCallbackQuery`.
  const defaultErrorText = "❌ Si è verificato un errore. Riprova più tardi.";
  const defaultErrorMessage = format`${code(defaultErrorText)}`;

  if (error instanceof TelegramError && error.message.includes("message is not modified")) {
    await (ctx as MyCallbackQueryContext).answerCallbackQuery(); // Stop animation of the button
    logger.error(`Telegram Error: ${error.message}`);
    return;
  } else if (error instanceof AxiosError) {
    const message =
      (error as AxiosError<BorsaItalianaHttpErrorResponse>).response?.data.message || error.message;
    const status = error.response?.status || "Unknown";
    const errorMessage = `Status ${status} - Message: ${message}`;
    logger.error(`Axios Error: ${errorMessage}`);
  } else {
    const unknownErrorMessage = (error as Error).message;
    logger.error(`Unknown Error: ${unknownErrorMessage}`);
  }

  // In un callback il messaggio con il prezzo (o con la lista degli alert)
  // esiste già e funziona: un errore generico non deve sovrascriverlo con
  // `editText`, altrimenti l'utente perde prezzo, ISIN e pulsanti e deve
  // ricercare il titolo. Mostriamo solo un toast e lasciamo tutto com'è,
  // così può ripremere "Aggiorna prezzo" o "Indietro".
  if (isCallbackContext(ctx)) {
    try {
      await ctx.answerCallbackQuery({ text: defaultErrorText });
    } catch (e) {
      logger.error(`Invio della notifica di errore a Telegram non riuscito: ${(e as Error).message}`);
    }

    return;
  }

  // In un comando testuale non c'è un messaggio da preservare: dopo il
  // `return` qui sopra `ctx` è per forza un `MyMessageContext`, quindi
  // l'errore generico va inviato come nuova risposta con `reply`.
  try {
    await ctx.reply(defaultErrorMessage);
  } catch (e) {
    logger.error(`Invio del messaggio di errore a Telegram non riuscito: ${(e as Error).message}`);
  }
};
