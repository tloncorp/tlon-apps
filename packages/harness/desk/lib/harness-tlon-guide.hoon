::  Tlon's product guide, which the desk ships under +root. `node
::  scripts/feature-map.mjs publish` writes those files from the guide in
::  packages/openclaw/skills/tlon-product-guide. +description is the
::  description in that guide's SKILL.md header, in whole sentences up to the
::  1,024 bytes a skill's description may hold; scripts/feature-map.test.mjs
::  fails when the two differ.
::
|%
++  name  'tlon-product-guide'
++  root  `path`/skills/tlon-product-guide
++  description
  %+  rap  3
  :~  'Answer questions about Tlon, Urbit, Tlon Messenger, Tlonbot, and OpenClaw — what they are, how they work, and how to use them. '
      'Covers signup and onboarding, contacts and invites, groups (which the app calls workspaces), channels (Chat/Notebook/Bulletin/Gallery), roles and permissions, DMs, bot setup, crons, connected services (MCP), slash commands, models and API keys, privacy and encryption, hosting, exporting, self-hosting, and support. '
      'A hosted Tlonbot can use models included with a ChatGPT, Claude or Grok subscription through Tlon\'s own connection flow; this is not generic API or OpenRouter billing. '
      'Use whenever someone asks what Tlon is, how a product feature works, what they can do with their node or bot, or asks to be walked through a task in the app. '
      'Whether the bot can work with another app (Notion, GitHub, Gmail, a calendar) is a question about connected services, answered here before that app\'s own skill; so is what the AI provider keeps, zero data retention included.'
  ==
--
