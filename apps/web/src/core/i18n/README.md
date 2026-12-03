# Internationalization

This module owns CSK Hub's locale contract in the web app: cookie behavior, the saved preference,
catalogue loading and the `use-intl` façade. Catalogues are in `apps/web/messages/`; locale
definitions (`locales.ts`, the default `sv`) are in `packages/shared/src/core/i18n/`. Read this
file before adding user-facing copy.

## Choosing the locale

URLs never carry a locale. Before mounting React, the app uses a valid `LOCALE` cookie
or checks the session and loads the signed-in Member's saved locale from their capabilities.
It records a saved locale in the cookie and loads the chosen catalogue (`loadMessages`).
Swedish (`sv`) is the fallback for signed-out visitors, missing preferences and failed lookups.
After startup, `adoptSavedLocale` can still initialize the locale when a Member signs in
and the browser has no locale cookie.

`LocaleSwitcher` switches the app at once and writes the cookie. Pass `saveLocalePreference` as
its `persistLocale` where the member is signed in, so the choice is saved for their other
browsers too; the public layout does this whenever a session exists.

Browser code must not write `LOCALE` directly. Use [`locale-cookie.ts`](./locale-cookie.ts),
or `useLocaleControl().changeLocale`, which also switches the catalogue. Browsers that chose a
language under next-intl still carry its cookie name; reading the cookie moves that choice to
`LOCALE` and deletes the old cookie. Drop that fallback once the old cookies have
expired, a year after the rename.

## Translation interface

Only this module imports `use-intl`; the architecture tests enforce it. Components use
`useTranslations` and `useFormatter` from `@/core/i18n/translations`. `I18nProvider` in
[`I18nProvider.tsx`](./I18nProvider.tsx) wraps the app once in `main.tsx`; do not add another provider or pass
a catalogue through props. Route options that cannot use hooks, such as a page's `head`, translate
with the router context's `t` instead (see [Titles and breadcrumbs](../../app/README.md#titles-and-breadcrumbs)).

Keep shared UI base components independent of this module. Shared controls read built-in labels
from [`UiLabelsProvider`](../../shared/ui/UiLabelsProvider.tsx), which defaults to English;
`I18nProvider` supplies `messages.Ui` to it. Keep the `Ui` namespace's keys aligned with the
`UiLabels` type in every catalogue. These labels are plain text, consumed without ICU formatting.
Keep application copy in the feature that owns it. [`validation-errors.tsx`](./validation-errors.tsx)
translates stable validation issue IDs for display.

`use-intl.d.ts` registers the English catalogue as the canonical message shape, so namespaces and
keys used through the façade are checked by TypeScript; the catalogue parity test checks that
every locale supplies that shape.

## Catalogues and keys

Catalogues are application-wide content assets in [`/messages`](../../../messages), one JSON file
per supported locale. The app imports them only through `I18nProvider.tsx`, one chunk per locale;
tests use [`messages.ts`](./messages.ts).

Keep the catalogues parallel. When adding a key, add its translation to every locale in the same
change. Group keys by a durable feature or screen namespace, not by individual source file:

```json
{
  "AccountSettings": {
    "language": {
      "title": "Language"
    }
  }
}
```

Translate every user-facing string, including headings, controls, empty states, dialogs, page
titles, and validation and error copy displayed to a member. Biome enforces `style/noJsxLiterals`
as an **error** except in `src/shared/ui/base/**`.

Preserve ICU placeholders and plural/select logic consistently across locales. Use ICU parameters
instead of concatenating translated fragments:

```json
"memberCount": "{count, plural, =0 {No members} one {# member} other {# members}}"
```

Adding a locale means updating `locales.ts` in `packages/shared` and adding a complete catalogue
here, plus its entry in `I18nProvider.tsx`; do not add an ad hoc list in a feature.

## API errors and validation

The API never translates: it answers stable error codes. Map a code to copy with `errorKind` from
`core/api-client/result.ts` (`GROUP_NAME_TAKEN` is the kind `group-name-taken`) and translate the
kind in the feature's namespace, typically under `errors`.

Keep Zod schemas as static, locale-neutral constants in `packages/shared`. Validation issues carry
stable IDs (and machine-readable parameters such as a minimum length), not translated text. Pass
issues directly to shared `InputField` or `SelectField` through `errors`;
[`LocalizedFormProvider`](./LocalizedFormProvider.tsx) supplies the formatter through shared
forms' [`ValidationMessagesContext`](../../shared/forms/validation-messages.ts). Validation
messages stand on their own beneath the field, without interpolating its label. The `error` prop
remains already-formatted content and takes precedence over `errors`. Use `useValidationMessage`
when displaying validation errors elsewhere.

Register new validation IDs in `validationMessageIds` in `packages/shared/src/shared/schemas.ts` and
add matching keys under `Common.validation` in every catalogue. `useValidationMessage` maps Zod's
numeric `minimum` to `count` and passes custom refinement `params` through.

Emails and notifications are composed by the API in the recipient's locale.

## Verification

Run `bun typecheck`, `bun lint` and `bun run --cwd apps/web test` after i18n changes, and the
locale journeys (`bun run e2e locale`) after changing locale behavior.
