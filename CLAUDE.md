# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Plan and sub-docs

Before starting any task, read docs/PLAN.md: a part-by-part plan with checklists, tests and success criteria per part. Work happens within one part at a time; don't start a new part without closing the previous one, and don't change a part's scope without the user's approval (propose it instead). Mark `[x]` in PLAN.md the moment a subtask is done, in the same change that implements it.

Other docs to check when relevant: docs/MODELO_DATOS.md (Firestore schema, rules summary — keep in sync with firestore.rules and src/app/shared/modelo.ts), docs/DEUDA_TECNICA.md (accepted MVP shortcuts and how to resolve them later), src/app/AGENTS.md (code structure and conventions), scripts/AGENTS.md, docs/AGENTS.md.

## Commands

```bash
npm run emulators      # Start Firebase emulators (Auth, Firestore, Storage); UI at http://127.0.0.1:4000
npm run seed           # In another terminal: wipe and load emulator test data (needs emulators running)
npm start              # ng serve, dev server at http://localhost:4200, connects to the emulators
npm test               # Unit tests (Vitest via ng test); excludes *.emu.spec.ts
npm run test:emu       # Integration tests (*.emu.spec.ts); spins up its own emulators
npm run build          # Production build to dist/glosar/browser
```

Single unit test file:
```bash
ng test --include src/app/pacientes/busqueda.spec.ts
```

Single `*.emu.spec.ts` file (these share emulator state, so run one at a time):
```bash
firebase emulators:exec --project demo-glosar --only auth,firestore "ng test --configuration emuladores --include src/app/pacientes/pacientes.service.emu.spec.ts"
```

Requires Node 24+ and Java 25+ (Firestore emulator). In the emulators, Google login shows a simulated account picker — use medica@glosar.test or an account listed in scripts/medicos.local.json (gitignored; see scripts/AGENTS.md).

## Architecture

Angular standalone app (signals, no NgModules, lazy-loaded routes). One feature folder per area under src/app/: auth, cifrado, pacientes, consultas, plantillas, ia, voz, calendario, asistente, registro, importar-exportar, evolucion, adjuntos, guias — plus shared/ (data model types in modelo.ts, pieces reused by two or more features) and testing/ (shared emulator test setup). See src/app/AGENTS.md for conventions (signals, `rxResource` for real-time data, the `.pagina`/`.boton`/`.formulario`/`.lista` global style classes, etc.).

Points that span multiple files and aren't obvious from one of them:

- **Data model**: Firestore schema is documented in docs/MODELO_DATOS.md, mirrored as TypeScript types in src/app/shared/modelo.ts, and enforced by firestore.rules. All three must stay in sync. Every `pacientes/{id}` doc has `ownerId`; everything nested under a patient (chat messages, consultas) inherits access because the rules read the parent patient doc. Top-level collections (plantillas, citas, usoIa, registro) carry their own `ownerId`.
- **Access control**: only emails present in `medicos/{email}` may use the app — firestore.rules checks the verified email of the Google account on every read/write, independently of Firebase Auth login succeeding. Users who log in but aren't listed land on the "Sin acceso" screen.
- **Consultation lifecycle**: a `Consulta` is `abierta` or `cerrada`. Closing is one-way and enforced in firestore.rules — a closed consultation accepts only "notas posteriores" (`MensajeConsulta.posterior: true`), never edits to existing messages or fields.
- **AI**: every Gemini call goes through the single `IaService` (src/app/ia/ia.service.ts), which enforces the daily limit and counts usage via `UsoIaService` (resets at Pacific midnight, matching Gemini's quota reset) before calling the model, and maps quota/network errors to one of `MENSAJE_AGOTADO` / `MENSAJE_POR_MINUTO` / `MENSAJE_ERROR`. The model id is the single constant `MODELO` in that file. Audio is sent inline to Gemini inside the request and discarded — only the transcribed text is persisted, never the audio itself. Tests replace the `MODELO_IA` injection token with a fake model; never call real Gemini from a test.
- **Function calling**: asistente/ exposes four functions to Gemini (`buscar_paciente`, `crear_cita`, `abrir_consulta_nueva`, `citas_del_dia`). `IaService.conversar()` returns the model's raw turn content so it can be echoed back in the next request — Gemini requires receiving its own prior turn verbatim (including its reasoning signature) to continue a function-calling conversation.
- **Real-time UI**: screens read Firestore through listeners (`rxResource` with `stream`, fed by route params arriving as `input()`) instead of one-shot fetches, so a write — including one made by the assistant's function calls — updates every open screen without a reload.
- **Injection context**: @angular/fire calls must happen inside an Angular injection context; services wrap them (`enContexto`, see src/app/AGENTS.md) or @angular/fire silently stops tracking the pending task.
- **Audit log**: every mutation goes through `RegistroService.guardar`, which writes the entity change and its `registro/` entry in the same batch — this is what guarantees no mutation escapes the audit log. Viewing a patient or consultation is logged explicitly with `registrar`. firestore.rules blocks editing or deleting `registro/` entries outright.
- **Encryption**: what identifies a patient (name, document, contact) is stored only as one AES-GCM blob in `pacientes/{id}.datos`, encrypted in the browser with the doctor's data key; firestore.rules reject any other patient field. The key lives only in memory (ClaveService), wrapped in `claves/{uid}` with a PBKDF2 key from her passphrase and with a one-time recovery code. It is forgotten on logout, reload, or 30 minutes idle; the `conClave` guard sends to /desbloquear. Temporary (for testing the product): until she creates her passphrase in /configuracion, the key is wrapped with the fixed `FRASE_PROVISORIA` and the guard opens it without asking (no idle lock); see docs/DEUDA_TECNICA.md. Only PacientesService encrypts/decrypts, so sorting and search run client-side. Clinical text stays unencrypted (pseudonymized from part 23) so it can go to the AI.
- **Google Calendar**: sync is one-way, app -> Google, sending only the patient's initials and the appointment time ("Consulta M. L."), never clinical data. Appointments don't store the name; it comes from the decrypted patient list. OAuth is client-side via Google Identity Services; the token lives only in the tab, never persisted server-side.
- **PWA/Capacitor**: the service worker only activates in production builds — test installability by serving `dist/glosar/browser` (e.g. `npx http-server dist/glosar/browser`), not via `ng serve`. Capacitor's `webDir` is `dist/glosar/browser`.

## Testing conventions

- Unit tests (`*.spec.ts`) live beside the code and run with `ng test` / `npm test`; no Firebase or network access.
- Integration tests (`*.emu.spec.ts`) run only via `npm run test:emu`, against the Firebase Emulator Suite under projectId `demo-glosar` (never production). `vitest-emuladores.config.mts` sets `fileParallelism: false` because these tests share emulator state and must run one file at a time. `clearFirestore()` between tests also wipes `medicos/`, so each test must re-enable the doctor account before relying on access.
- AI and Google Calendar are always simulated in tests, never called for real.
