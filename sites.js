/** Sites offered for pinning, shared by every edition of the extension. */
const CURATED_SITES = [
  // Quick Access (also appears in discover)
  { name: 'ChatGPT',         url: 'https://chatgpt.com/',              cat: 'ai',          desc: 'Leading AI chat assistant',           quickAccess: true },
  { name: 'Google',          url: 'https://www.google.com/',           cat: 'tools',       desc: 'Search the web',                       quickAccess: true },
  { name: 'Facebook',        url: 'https://www.facebook.com/',         cat: 'social',      desc: 'Connect with friends and family',       quickAccess: true },
  { name: 'DeepL',           url: 'https://www.deepl.com/',            cat: 'tools',       desc: 'Accurate AI-powered translations',      quickAccess: true },
  // Discover list
  { name: 'Claude',          url: 'https://claude.ai/',                cat: 'ai',          desc: 'AI assistant by Anthropic' },
  { name: 'Gemini',          url: 'https://gemini.google.com/',        cat: 'ai',          desc: 'AI assistant by Google' },
  { name: 'Perplexity',      url: 'https://www.perplexity.ai/',        cat: 'ai',          desc: 'AI-powered search engine' },
  { name: 'DeepSeek',        url: 'https://chat.deepseek.com/',        cat: 'ai',          desc: 'Open-source AI assistant' },
  { name: 'Grok',            url: 'https://grok.com/',                 cat: 'ai',          desc: 'AI assistant by xAI' },
  { name: 'Mistral',         url: 'https://chat.mistral.ai/',          cat: 'ai',          desc: 'Mistral AI chat assistant' },
  { name: 'Meta AI',         url: 'https://www.meta.ai/',              cat: 'ai',          desc: 'Meta AI assistant' },
  { name: 'HuggingChat',     url: 'https://huggingface.co/chat/',      cat: 'ai',          desc: 'Open-source AI chat' },
  { name: 'Duck.ai',         url: 'https://duck.ai/',                  cat: 'ai',          desc: 'Private AI chat by DuckDuckGo' },
  { name: 'Poe',             url: 'https://poe.com/',                  cat: 'ai',          desc: 'Multi-model AI chat' },
  { name: 'Qwen',            url: 'https://chat.qwen.ai/',           cat: 'ai',          desc: 'Qwen AI chat assistant' },
  { name: 'Instagram',       url: 'https://www.instagram.com/',        cat: 'social',      desc: 'Connect with friends, share moments' },
  { name: 'Twitter / X',     url: 'https://x.com/',                    cat: 'social',      desc: 'Join the conversation' },
  { name: 'LinkedIn',        url: 'https://www.linkedin.com/',         cat: 'social',      desc: 'Professional networking' },
  { name: 'Discord',         url: 'https://discord.com/app',           cat: 'social',      desc: 'Chat with your communities' },
  { name: 'YouTube',         url: 'https://www.youtube.com/',          cat: 'video',       desc: 'Watch videos and live streams' },
  { name: 'Netflix',         url: 'https://www.netflix.com/',          cat: 'video',       desc: 'Watch movies and TV shows' },
  { name: 'Twitch',          url: 'https://www.twitch.tv/',            cat: 'video',       desc: 'Watch live game streams' },
  { name: 'Spotify',         url: 'https://open.spotify.com/',         cat: 'music',       desc: 'Stream music and podcasts' },
  { name: 'SoundCloud',      url: 'https://soundcloud.com/',           cat: 'music',       desc: 'Discover and share music' },
  { name: 'Amazon',          url: 'https://www.amazon.com/',           cat: 'shopping',    desc: 'Shop millions of products' },
  { name: 'Hacker News',     url: 'https://news.ycombinator.com/',     cat: 'news',        desc: 'Tech news and discussion' },
  { name: 'BBC News',        url: 'https://www.bbc.com/news',          cat: 'news',        desc: 'World news coverage' },
  { name: 'Notion',          url: 'https://www.notion.com/',           cat: 'productivity',desc: 'All-in-one workspace' },
  { name: 'GitHub',          url: 'https://github.com/',               cat: 'productivity',desc: 'Build and ship software' },
  { name: 'Trello',          url: 'https://trello.com/',               cat: 'productivity',desc: 'Visual project management' },
  { name: 'Figma',           url: 'https://www.figma.com/',            cat: 'productivity',desc: 'Collaborative design tool' },
  { name: 'Google Maps',     url: 'https://maps.google.com/',          cat: 'tools',       desc: 'Navigate and explore the world' },
  { name: 'Stack Overflow',  url: 'https://stackoverflow.com/',        cat: 'tools',       desc: 'Q&A for developers' },
  { name: 'Yahoo Mail',      url: 'https://mail.yahoo.com/',           cat: 'productivity',desc: 'Check your Yahoo email' },
];

/** Choices for the home AI: every AI above, plus Copilot. */
const AI_PROVIDERS = [
  ...CURATED_SITES.filter((s) => s.cat === 'ai').map(({ name, url }) => ({ name, url })),
  { name: 'Copilot', url: 'https://copilot.microsoft.com/' },
];

globalThis.SidekickSites = { CURATED_SITES, AI_PROVIDERS };
