# A Member locale is a default with per-browser overrides

A Member's saved locale gives new browsers a default. A browser can then use a
different language through its `NEXT_LOCALE` cookie without changing the Member's
preference for other browsers. Public URLs stay locale-neutral so shared links work
with each reader's language.

The web app uses the browser cookie at startup and adopts the saved preference once
the session is available for a browser without a locale cookie. Changing the language
in Account Settings updates the saved preference and the current browser. See the
[web i18n guide](../../apps/web/src/core/i18n/README.md#choosing-the-locale).
