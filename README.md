# Bot Borsa Italiana Alert

Bot Telegram per monitorare i prezzi dei titoli della Borsa Italiana e inviare notifiche automatiche quando i prezzi superano o scendono al di sotto delle soglie target impostate dagli utenti.

---

## Funzionalità

- **Monitoraggio prezzi in tempo reale** dei titoli della Borsa Italiana
- **Sistema di alert bidirezionali** con notifiche Telegram per superamento e discesa delle soglie
- **Interfaccia bot Telegram** con menu comandi intuitivo
- **Integrazione API sicura** con Borsa Italiana
- **Database MongoDB** per persistenza dati
- **CronJob automatico** per controllo prezzi periodico
- **Graceful shutdown** con stop ordinato di bot, server, job e database
- **Gestione utenti** con profili personalizzati e tracciamento notifiche Kofi
- **Logging strutturato** con Pino
- **Containerizzazione Docker** per deployment semplificato

## Stack Tecnologico

- **Linguaggio:** TypeScript con `strict`, `noUnusedParameters` e `noUnusedLocals`
- **Runtime:** [Bun](https://bun.sh/)
- **Framework/Librerie:**
  - [gramio](https://gramio.dev/) (Bot Telegram)
  - [Prisma](https://www.prisma.io/) (ORM per MongoDB)
  - [Axios](https://axios-http.com/) (Client HTTP)
  - [cron](https://github.com/kelektiv/node-cron) (Scheduling)
  - [p-limit](https://github.com/sindresorhus/p-limit) (Concorrenza limitata sulle chiamate API)
  - [pino](https://getpino.io/) (Logging)
  - [Zod](https://zod.dev/) (Validazione runtime degli input)
- **Database:** MongoDB con Prisma
- **Containerizzazione:** Docker
- **Pattern:** Singleton, Separation of Concerns

## Iniziare

### Prerequisiti

- Bun (installabile con `curl -fsSL https://bun.sh/install | bash`)
- MongoDB (locale o cloud)
- Docker (opzionale, per setup containerizzato)

### Setup

1. **Clona il repository:**

   ```bash
   git clone https://github.com/miketester10/BorsaItalianaAlert.git
   cd BorsaItalianaAlert
   ```

2. **Installa le dipendenze:**

   ```bash
   bun install
   ```

3. **Configura le variabili ambiente:**
   - Copia `.env.example` in `.env` nella root del progetto e compila i valori richiesti (vedi sotto)

4. **Avvia MongoDB:**
   - Usa la tua istanza MongoDB (locale o cloud)

5. **Esegui le migrazioni del database:**

   ```bash
   bun prisma:generate
   bun prisma:push
   ```

6. **Avvia il bot in sviluppo:**

   ```bash
   bun dev
   ```

7. **Oppure avvia con Docker:**
   ```bash
   docker compose up -d
   ```

### Variabili Ambiente

Crea un file `.env` nella root del progetto con le seguenti variabili:

```env
# Bot Telegram
BOT_TOKEN=your_telegram_bot_token
OWNER_TELEGRAM_ID=your_telegram_user_id

# Database MongoDB
DATABASE_URL=mongodb://localhost:27017/borsa_italiana_alert

# API Borsa Italiana
BORSA_ITALIANA_API=your_borsa_italiana_api_endpoint
BORSA_ITALIANA_API_TAIL=your_borsa_italiana_api_tail_endpoint
BORSA_ITALIANA_JWT=your_borsa_italiana_jwt_token

# Express Server
PORT=3000

# Environment
NODE_ENV=development

# Delay tra i messaggi dei comandi kofi (millisecondi, default 500)
KOFI_DELAY_MS=500
```

### Script Principali

- `bun dev` — Avvia il bot in modalità sviluppo (hot reload)
- `bun start` — Avvia il bot in modalità produzione
- `bun typecheck` — Esegue il typecheck TypeScript senza emissione
- `bun run test` — Esegue la suite completa con i mock isolati per file.

### Perché i test di `errorHandler` possono fallire con `bun test`?

**Usa `bun run test` per la suite completa.** Lo script `test` di `package.json` esegue `bun test --isolate`. Scrivendo solo `bun test`, Bun avvia direttamente il suo test runner e salta lo script. Senza isolamento, un mock registrato in un file può restare attivo quando Bun esegue il file successivo.

I due gruppi di test hanno obiettivi diversi.

| Test | Cosa viene eseguito | Cosa viene simulato |
|---|---|---|
| Comandi `/prezzo` e `/alert` | Il comando reale | [shared-mocks.ts](tests/helpers/shared-mocks.ts) sostituisce `errorHandler` con una funzione asincrona vuota che registra le chiamate. Basta verificare che il comando le passi l'errore. |
| [error-handler.test.ts](tests/handlers/error-handler.test.ts) | La funzione `errorHandler` reale | I metodi Telegram `answerCallbackQuery`, `reply` ed `editText` registrano le chiamate senza contattare Telegram. Anche il logger è simulato. |

Per esempio, quando si verifica un errore durante un callback, il test si aspetta che `errorHandler` chiami `answerCallbackQuery` una volta per mostrare il toast e lasci intatto il messaggio, senza chiamare `editText`.

Se i test dei comandi hanno già registrato il mock nello stesso ambiente, anche l'import dinamico di `errorHandler` può restituire la funzione vuota. Questa registra di essere stata chiamata e termina subito. Il test conta quindi **zero chiamate a `answerCallbackQuery` invece di una**. Per lo stesso motivo, nel test di un comando testuale manca la chiamata a `reply`. Controllare soltanto che `editText` non sia stato chiamato darebbe un falso positivo, perché anche la funzione vuota soddisfa quella condizione.

Eseguendo `bun test tests/handlers/error-handler.test.ts` da solo, nessun altro file registra quel mock. Con `--isolate`, ogni file ha un ambiente separato e il risultato della suite completa è indipendente dall'ordine di esecuzione dei due gruppi.

### Docker

- `docker compose up -d` — Avvia il bot in container (immagine `oven/bun` pinnata)
- `docker compose down` — Ferma e rimuove i container

## Comandi del Bot

### Comandi Utente

- `/start` — Avvia il bot e registra l'utente
- `/prezzo <ISIN>` — Mostra il prezzo attuale di un titolo
- `/alert <ISIN> <prezzo>` — Crea un alert per un titolo
- `/alerts_attivi` — Lista tutti gli alert attivi dell'utente
- `/elimina_alerts` — Elimina tutti gli alert dell'utente
- `/help` — Mostra l'elenco dei comandi disponibili per gli utenti

L'ISIN è case-insensitive: minuscole accettate e normalizzate a maiuscolo (es. `it0003128367` = `IT0003128367`).

### Comandi Admin

- `/admin` — Mostra l'elenco dei comandi riservati all'amministratore

### Esempi di Utilizzo

```
/prezzo IT0003128367
/alert IT0003128367 15.50
/alerts_attivi
```

## Sistema di Alert

Il bot monitora automaticamente i prezzi dei titoli configurati e invia notifiche intelligenti quando:

- **🟢 Prezzo supera la soglia target** (condizione "above") - Notifica di opportunità di vendita
- **🔴 Prezzo scende sotto la soglia target** (condizione "below") - Notifica di opportunità di acquisto

### Logica di Notifica

Il sistema utilizza una logica bidirezionale che distingue tra:

- **Condizioni di superamento** (prezzo > target)
- **Condizioni di discesa** (prezzo < target)
- **Condizioni di equilibrio** (prezzo = target) - Nessuna notifica

### CronJob

- **Modalità Test:** Controllo ogni minuto
- **Modalità Produzione:** Controllo ogni 2 minuti (lun-ven, 07:00-18:58)

## Struttura del Progetto

```
├── src/
│   ├── handlers/        # Logica di business (bot, alert, api, database, error)
│   │   ├── bot/         # Gestione bot Telegram
│   │   ├── alert/       # Logica alert e notifiche
│   │   ├── api/         # Integrazione API esterne
│   │   ├── database/    # Operazioni database
│   │   ├── server       # Express server
│   │   └── error/       # Gestione errori
│   ├── utils/           # Utility helpers (es. formattazione prezzi)
│   ├── types/           # Tipi TypeScript
│   ├── dto/             # Data Transfer Objects
│   ├── interfaces/      # Interfacce TypeScript
│   ├── enums/           # Enumerazioni
│   ├── config/          # Validazione env Zod fail-fast (schema + parse all'avvio)
│   ├── jobs/            # CronJob e task schedulati
│   ├── lifecycle/       # Lifecycle app (es. graceful shutdown)
│   ├── logger/          # Configurazione logging
│   ├── schemas/         # Schemi Zod per validazione input
│   └── main.ts          # Punto di ingresso
├── .github/
│   └── workflows/
│       └── deploy.yml   # CI/CD: deploy automatico su VPS al push su main
├── prisma/              # Schema database e migrazioni
├── tests/               # Suite di test (commands, config, fixtures, helpers, interfaces, jobs, schemas, server, utils)
├── docker-compose.yml   # Configurazione Docker
├── package.json
├── tsconfig.json
└── README.md
```

## Deploy automatico (GitHub Actions)

Il repository include una pipeline CI/CD in `.github/workflows/deploy.yml` che esegue il **deploy automatico su VPS** ad ogni push sul branch `main`.

La pipeline **non parte** se il push tocca solo file esclusi (`**.md`, `AGENTS.md`, `LICENSE`, `.gitignore`, `.env.example`): non servono al container, che monta il repo live.

### Come funziona

- All'evento `push` su `main`, la pipeline:
  - prima esegue il job `verifica-codice-pre-deploy`: installa dipendenze (`bun install --frozen-lockfile`), validazione schema (`bun prisma:generate`), typecheck (`bun typecheck`), test (`bun test --isolate`)
  - solo se la verifica passa, esegue il job `deploy-vps`:
    - decodifica la chiave PEM in formato Base64 configurata nei Secrets
    - si connette via SSH al VPS (es. istanza EC2) usando la chiave PEM
    - fa `git pull` nella cartella del progetto sul server
    - riavvia il container Docker solo se ci sono modifiche

### Secrets richiesti

Configura questi Secrets nel repository (Settings → Secrets and variables → Actions):

- `VPS_USER` — utente SSH del server (es. `ubuntu` per macchine EC2 Ubuntu)
- `VPS_PEM_BASE64` — il contenuto della tua chiave privata `.pem` convertita in Base64 (puoi generarlo con `cat tuachiave.pem | base64 -w 0` da terminale Linux/Mac)
- `VPS_HOST` — host/IP pubblico del VPS (es. `1.2.3.4`)

La pipeline si aspetta che il progetto sul VPS sia in `/home/ubuntu/BorsaItalianaAlert` e che il server abbia Docker installato (se usi un utente diverso da `ubuntu`, ad esempio, potresti dover modificare il percorso nella Action).

## Architettura

### Design Patterns

- **Singleton Pattern:** Implementato in tutti gli handler per garantire istanze uniche
- **Service Locator leggero:** Le singleton vengono risolte tramite `getInstance()` nei moduli di orchestrazione
- **Separation of Concerns:** Ogni handler ha responsabilità specifiche

### Gestione Errori

- **Error Handler centralizzato** per gestione uniforme degli errori
- **Try-catch consistenti** in tutti i metodi
- **Logging strutturato** con Pino per debugging

### Lifecycle & Shutdown

#### Flow di avvio

All'avvio dell'app il flusso è il seguente:

1. `main.ts` registra gli handler di shutdown (`SIGINT`, `SIGTERM`) tramite `registerProcessShutdown()`.
2. Viene avviato il server Express per l'endpoint health-check.
3. Viene aperta la connessione al database MongoDB tramite Prisma.
4. Viene avviato il bot Telegram e inizializzati comandi/menu.
5. Parte il job di monitoraggio prezzi:
   - `NODE_ENV=development` → job test (ogni minuto)
   - `NODE_ENV=production` → job produzione (lun-ven, 07:00-18:58, ogni 2 minuti)

#### Flow di shutdown graceful

Quando arriva un segnale di stop o un errore in startup:

1. Viene attivato `shutdown(exitCode, reason)`.
2. Il job di monitoraggio viene fermato.
3. In parallelo vengono chiusi:
   - bot Telegram
   - server Express
   - connessione database
4. L'app termina con `process.exit(exitCode)`:
   - `0` su shutdown volontario (`SIGINT`, `SIGTERM`)
   - `1` su errore di startup

### Type Safety

- **Interfacce TypeScript** per tutte le strutture dati
- **Type Guards** per validazione runtime delle risposte API e opzioni Telegram
- **Tipi centralizzati** in `src/types/` per riutilizzabilità
- **DTO pattern** per trasferimento dati sicuro
- **Validazione input con Zod**: tutti gli input utente e parametri sono validati tramite schemi definiti in `src/schemas/`

### Validazione Input (Zod)

Gli input provenienti dagli utenti (comandi Telegram e parametri) sono validati con [Zod](https://zod.dev/). Questo garantisce formati coerenti, messaggi di errore chiari e tipizzazione inferita.

- Posizione schemi: `src/schemas/`
- File principale: `src/schemas/input-validator.schema.ts`

### Validazione Env (Zod, fail-fast)

Tutte le variabili d'ambiente sono validate all'avvio con [Zod](https://zod.dev/): se una manca o non è valida, l'app termina subito con la lista degli errori invece di fallire a runtime (`NaN`, `Bearer undefined`).

- Posizione: `src/config/` (`env.schema.ts` = schema, `env.ts` = parse + export tipizzato)
- Nessun altro file legge `process.env` direttamente

## Database Schema

### Modelli Prisma

```prisma
model User {
  telegramId      Int        @id @map("_id")
  name            String
  username        String?
  status          UserStatus @default(active)
  statusChangedAt DateTime?

  kofiNotified    Boolean    @default(false)
  kofiNotifiedAt  DateTime?
  kofiDonatedAt   DateTime?

  alerts          Alert[]
  createdAt       DateTime   @default(now())
  updatedAt       DateTime   @updatedAt

  @@index([status])
}

model Alert {
  id             String    @id @default(auto()) @map("_id") @db.ObjectId
  isin           String
  label          String
  alertPrice     Float
  lastCondition  Condition
  lastCheckPrice Float
  userTelegramId Int
  user           User      @relation(fields: [userTelegramId], references: [telegramId])
  createdAt      DateTime  @default(now())
  updatedAt      DateTime  @updatedAt

  // @@unique crea un indice composto che impedisce i duplicati anche con inserimenti simultanei (race condition).
  // userTelegramId resta al primo posto per usare lo stesso indice nelle ricerche per solo utente.
  @@unique([userTelegramId, isin, alertPrice])
}

enum Condition {
  above
  below
  equal
}

enum UserStatus {
  active
  blocked
  deactivated
}
```

Lo stato `status` traccia la raggiungibilità dell'utente: `active` (raggiungibile), `blocked` (ha bloccato il bot) e `deactivated` (account eliminato). Il campo viene aggiornato automaticamente quando Telegram restituisce un errore di blocco o disattivazione durante l'invio di una notifica, e riportato ad `active` quando l'utente interagisce di nuovo con il bot. Il job di monitoraggio prezzi elabora solo gli alert degli utenti `active`, evitando chiamate API inutili per utenti non più raggiungibili.

### Unicità degli alert

Ogni utente può registrare una sola volta la stessa coppia ISIN e prezzo. Il controllo iniziale evita una chiamata API per gli alert esistenti. Se due richieste superano il controllo insieme (race condition), l'indice univoco di MongoDB consente un solo inserimento. Il bot risponde alla seconda richiesta con «⚠️ Alert già registrato.».

**Prima del primo deploy su un database esistente**, verifica se ci sono duplicati. Il container esegue `prisma db push` prima di avviare il bot e la creazione dell'indice fallisce se ci sono combinazioni ripetute. Esegui questa query di sola lettura in `mongosh` sul database di destinazione.

```javascript
db.Alert.aggregate([
  { $group: {
      _id: { userTelegramId: "$userTelegramId", isin: "$isin", alertPrice: "$alertPrice" },
      totale: { $sum: 1 }
  } },
  { $match: { totale: { $gt: 1 } } },
  { $count: "gruppiDuplicati" }
])
```

Un risultato vuoto indica che non sono stati trovati duplicati. Se compare un conteggio, sospendi il deploy e verifica quali alert conservare prima di applicare il vincolo. Il codice non elimina gli alert esistenti.

## API Integration

### Borsa Italiana API

- **Endpoint:** Integrazione con API ufficiali Borsa Italiana
- **Autenticazione:** Bearer token JWT
- **Rate Limiting:** Gestione automatica delle chiamate API
- **Validazione:** Type guards per risposte API; Zod per input utente

### Ottimizzazioni

- **Raggruppamento ISIN:** Riduzione chiamate API duplicate
- **Caching implicito:** Riutilizzo prezzi per alert multipli
- **Error handling:** Gestione graceful degli errori API
- **Concorrenza controllata:** chiamate HTTP in parallelo con [p-limit](https://github.com/sindresorhus/p-limit)
- **HTTP keep-alive:** client Axios dedicato con `http/https.Agent` (pool connessioni, `timeout` 10 secondi)

## Contribuire

Le pull request sono benvenute! Per modifiche importanti, apri prima un issue per discutere le modifiche proposte.

## Licenza

Questo progetto è sotto licenza MIT. Vedi il file [LICENSE](LICENSE) per i dettagli.

---

**Nota:** Questo bot è per uso educativo e personale. Assicurati di rispettare i termini di servizio delle API utilizzate.
