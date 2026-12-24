import type { TechKind } from "@/lib/survey/types";

/**
 * How to recognise what a site is built with. To teach Plumbline a new one, add a line.
 *
 * - `file` looks at the addresses of scripts, styles, images and frames
 * - `header` looks at one response header, `cookie` at cookie names
 * - `generator` looks at <meta name="generator">
 * - `html` looks at the source of the page. Use it last, with a pattern that cannot appear by chance
 *
 * If a pattern has a group, the text in it is shown as the version.
 */
export interface Signature {
  name: string;
  kind: TechKind;
  file?: RegExp;
  header?: [name: string, value: RegExp];
  cookie?: RegExp;
  generator?: RegExp;
  html?: RegExp;
}

export const SIGNATURES: Signature[] = [
  // Frameworks
  { name: "Next.js", kind: "framework", file: /\/_next\/static\//, header: ["x-powered-by", /^next\.js/i], html: /id="__next"|self\.__next_f/ },
  { name: "Nuxt", kind: "framework", file: /\/_nuxt\//, html: /id="__nuxt"|window\.__NUXT__/ },
  { name: "Astro", kind: "framework", file: /\/_astro\//, generator: /^astro(?: v([\d.]+))?/i, html: /<astro-island/ },
  { name: "SvelteKit", kind: "framework", file: /\/_app\/immutable\//, html: /data-sveltekit-|__sveltekit_/ },
  { name: "Remix or React Router", kind: "framework", html: /window\.__(remixContext|reactRouterContext)/ },
  { name: "Gatsby", kind: "framework", html: /id="___gatsby"/, generator: /^gatsby ([\d.]+)/i },
  { name: "Angular", kind: "framework", html: /ng-version="([\d.]+)"/ },
  { name: "AngularJS", kind: "framework", file: /angular(?:js)?[@/.-]?(1\.\d+\.\d+)/i, html: /\sng-app=/ },
  { name: "React", kind: "framework", file: /\/react(?:-dom)?[@.-](?:(\d+\.\d+\.\d+)|production)/i, html: /data-reactroot|data-reactid=/ },
  { name: "Vue", kind: "framework", file: /\/vue(?:@|\/)?(\d+\.\d+\.\d+)?[/.](?:dist|global|min|runtime|js)/i, html: /data-v-app|data-server-rendered="true"/ },
  { name: "Svelte", kind: "framework", html: /class="[^"]*\bsvelte-[a-z0-9]{6,7}\b/ },
  { name: "Qwik", kind: "framework", html: /<html[^>]+q:version="([\d.]+)/ },
  { name: "Ember", kind: "framework", html: /id="ember\d+"|name="[^"]+\/config\/environment"/ },
  { name: "Alpine.js", kind: "library", file: /alpinejs(?:@([\d.]+))?/i, html: /\sx-data=/ },
  { name: "htmx", kind: "library", file: /htmx(?:\.org)?(?:@([\d.]+))?/i, html: /\shx-(?:get|post|swap)=/ },
  { name: "Hotwire Turbo", kind: "library", html: /data-turbo-(?:track|frame|stream)|<turbo-frame/ },
  { name: "Stimulus", kind: "library", html: /\sdata-controller="[\w-]+"[^>]*data-action=/ },
  { name: "Livewire", kind: "framework", html: /\swire:(?:id|snapshot|initial-data)=/ },
  { name: "Laravel", kind: "framework", cookie: /^laravel_session$/i },
  { name: "Django", kind: "framework", html: /name="csrfmiddlewaretoken"/ },
  { name: "Ruby on Rails", kind: "framework", html: /<meta name="csrf-param" content="authenticity_token"/ },
  { name: "ASP.NET", kind: "framework", header: ["x-aspnet-version", /([\d.]+)/], cookie: /^asp\.net_sessionid$/i, html: /name="__VIEWSTATE"/ },
  { name: "Express", kind: "framework", header: ["x-powered-by", /^express$/i] },
  { name: "Flutter web", kind: "framework", file: /flutter_bootstrap\.js|main\.dart\.js/ },
  { name: "Vite", kind: "framework", file: /\/@vite\/client|\/assets\/index-[\w-]{8}\.js$/ },

  // Languages and servers
  { name: "PHP", kind: "language", header: ["x-powered-by", /^php(?:\/([\d.]+))?/i], cookie: /^phpsessid$/i },
  { name: "Java", kind: "language", cookie: /^jsessionid$/i },
  { name: "nginx", kind: "hosting", header: ["server", /^nginx(?:\/([\d.]+))?/i] },
  { name: "Apache", kind: "hosting", header: ["server", /^apache(?:\/([\d.]+))?/i] },
  { name: "LiteSpeed", kind: "hosting", header: ["server", /litespeed/i] },
  { name: "Caddy", kind: "hosting", header: ["server", /^caddy/i] },
  { name: "Microsoft IIS", kind: "hosting", header: ["server", /microsoft-iis\/?([\d.]+)?/i] },
  { name: "OpenResty", kind: "hosting", header: ["server", /openresty/i] },

  // Content management systems
  { name: "WordPress", kind: "cms", file: /\/wp-(?:content|includes)\//, generator: /^wordpress ?([\d.]+)?/i, header: ["link", /rel="https:\/\/api\.w\.org\/"/] },
  { name: "Drupal", kind: "cms", generator: /^drupal ?(\d+)?/i, header: ["x-generator", /^drupal ?(\d+)?/i], file: /\/sites\/(?:default|all)\/(?:files|themes|modules)\// },
  { name: "Joomla", kind: "cms", generator: /^joomla/i, file: /\/media\/(?:jui|system)\/js\// },
  { name: "Ghost", kind: "cms", generator: /^ghost ?([\d.]+)?/i },
  { name: "Hugo", kind: "cms", generator: /^hugo ?([\d.]+)?/i },
  { name: "Jekyll", kind: "cms", generator: /^jekyll(?: v([\d.]+))?/i },
  { name: "Eleventy", kind: "cms", generator: /^eleventy(?: v([\d.]+))?/i },
  { name: "Hexo", kind: "cms", generator: /^hexo ?([\d.]+)?/i },
  { name: "Docusaurus", kind: "cms", generator: /^docusaurus(?: v([\d.]+))?/i },
  { name: "VitePress", kind: "cms", generator: /^vitepress(?: v([\d.]+))?/i, html: /id="VPContent"/ },
  { name: "Starlight", kind: "cms", generator: /^starlight(?: v([\d.]+))?/i },
  { name: "MkDocs", kind: "cms", generator: /^mkdocs-?([\d.]+)?/i },
  { name: "Sphinx", kind: "cms", file: /_static\/(?:documentation_options|doctools|sphinx_highlight)\.js/ },
  { name: "GitBook", kind: "cms", generator: /gitbook/i, file: /gitbook\.(?:io|com)/ },
  { name: "MediaWiki", kind: "cms", generator: /^mediawiki ([\w.-]+)/i },
  { name: "TYPO3", kind: "cms", generator: /^typo3/i, file: /\/typo3(?:temp|conf)\// },
  { name: "Contentful", kind: "cms", file: /images\.ctfassets\.net/ },
  { name: "Sanity", kind: "cms", file: /cdn\.sanity\.io/ },
  { name: "Prismic", kind: "cms", file: /images\.prismic\.io|static\.cdn\.prismic\.io/ },
  { name: "Storyblok", kind: "cms", file: /a\.storyblok\.com/ },
  { name: "Adobe Experience Manager", kind: "cms", file: /\/etc\.clientlibs\/|\/content\/dam\// },
  { name: "Sitecore", kind: "cms", cookie: /^sc_analytics_global_cookie$/i, file: /\/-\/media\// },
  { name: "Substack", kind: "cms", file: /substackcdn\.com/ },
  { name: "Medium", kind: "cms", file: /(?:cdn-client|miro)\.medium\.com/ },
  { name: "Blogger", kind: "cms", generator: /^blogger$/i, file: /blogger\.com\/static|\.bp\.blogspot\.com/ },
  { name: "Tumblr", kind: "cms", file: /assets\.tumblr\.com/ },
  { name: "Discourse", kind: "cms", generator: /^discourse ?([\d.]+)?/i },

  // Shops
  { name: "Shopify", kind: "shop", file: /cdn\.shopify\.com|\/cdn\/shop\//, header: ["powered-by", /shopify/i] },
  { name: "WooCommerce", kind: "shop", file: /\/plugins\/woocommerce\//, generator: /^woocommerce ?([\d.]+)?/i },
  { name: "Magento", kind: "shop", html: /data-mage-init=|Magento_/, cookie: /^mage-/i },
  { name: "PrestaShop", kind: "shop", generator: /^prestashop/i, cookie: /^prestashop-/i },
  { name: "BigCommerce", kind: "shop", file: /cdn\d*\.bigcommerce\.com/ },
  { name: "OpenCart", kind: "shop", file: /\/catalog\/view\/(?:theme|javascript)\// },
  { name: "Dukaan", kind: "shop", file: /cdn\.(?:my)?dukaan\.(?:io|com)/ },

  // Website builders
  { name: "Wix", kind: "builder", generator: /^wix\.com/i, file: /static\.(?:parastorage|wixstatic)\.com/ },
  { name: "Squarespace", kind: "builder", file: /static1?\.squarespace\.com|assets\.squarespace\.com/, generator: /^squarespace/i },
  { name: "Webflow", kind: "builder", generator: /^webflow/i, html: /<html[^>]+data-wf-(?:page|site)=/ },
  { name: "Framer", kind: "builder", generator: /^framer/i, file: /framerusercontent\.com/ },
  { name: "Elementor", kind: "builder", file: /\/plugins\/elementor(?:-pro)?\//, generator: /^elementor ([\d.]+)/i },
  { name: "Divi", kind: "builder", file: /\/themes\/Divi\// },
  { name: "WPBakery", kind: "builder", file: /\/plugins\/js_composer\// },
  { name: "Carrd", kind: "builder", html: /<!--[^>]*carrd|https:\/\/carrd\.co\/build/i },
  { name: "Weebly", kind: "builder", file: /cdn\d?\.editmysite\.com/ },
  { name: "GoDaddy Website Builder", kind: "builder", generator: /^(?:starfield technologies|go daddy website builder)/i, file: /img\d\.wsimg\.com\/isteam/ },
  { name: "Google Sites", kind: "builder", file: /sites\.google\.com|lh\d\.googleusercontent\.com\/sitesv/ },
  { name: "Hostinger Website Builder", kind: "builder", generator: /^hostinger/i, file: /assets\.zyrosite\.com/ },
  { name: "Softr", kind: "builder", file: /softr-(?:assets|files)|assets\.softr/ },
  { name: "Bubble", kind: "builder", file: /\.cdn\.bubble\.io|\/package\/(?:run|static)_[a-z]+\//, header: ["x-bubble-perf", /./] },
  { name: "Typedream", kind: "builder", file: /typedream\.(?:com|app)/ },
  { name: "Unbounce", kind: "builder", file: /unbounce\.com/ },
  { name: "Notion", kind: "builder", file: /notion\.so|notion-static\.com/ },
  { name: "Super.so", kind: "builder", file: /assets\.super\.so/ },

  // Builders that write the code with AI
  { name: "Lovable", kind: "ai-builder", file: /lovable-uploads|cdn\.gpteng\.co|lovable\.(?:dev|app)\/(?:opengraph|badge|assets)/, html: /data-lov-id=|data-lovable-/, generator: /lovable/i },
  { name: "v0 by Vercel", kind: "ai-builder", generator: /^v0\.(?:dev|app)/i, file: /v0\.(?:dev|app)\/|hebbkx1anhila5yf\.public\.blob\.vercel-storage\.com/ },
  { name: "Bolt", kind: "ai-builder", file: /bolt\.new\/(?:badge|assets|static)|\/bolt-badge/, html: /made in bolt|built with bolt\.new/i },
  { name: "Base44", kind: "ai-builder", file: /base44\.(?:com|app)/ },
  { name: "Replit", kind: "ai-builder", file: /replit\.com\/public\/js\/replit-|replit-cdn/ },
  { name: "Durable", kind: "ai-builder", file: /durable\.(?:co|site)\// },
  { name: "10Web", kind: "ai-builder", file: /\/plugins\/(?:tenweb|10web)-/ },
  { name: "Emergent", kind: "ai-builder", file: /assets\.emergent\.sh/, html: /id="emergent-badge"/ },
  { name: "Same", kind: "ai-builder", file: /ext\.same-assets\.com|same\.new\// },

  // Hosting and delivery
  { name: "Vercel", kind: "hosting", header: ["x-vercel-id", /./], file: /\/_vercel\// },
  { name: "Netlify", kind: "hosting", header: ["x-nf-request-id", /./] },
  { name: "Cloudflare", kind: "hosting", header: ["cf-ray", /./] },
  { name: "GitHub Pages", kind: "hosting", header: ["server", /^github\.com$/i] },
  { name: "Amazon CloudFront", kind: "hosting", header: ["x-amz-cf-id", /./] },
  { name: "Amazon S3", kind: "hosting", header: ["server", /^amazons3$/i] },
  { name: "Fastly", kind: "hosting", header: ["x-served-by", /^cache-/i] },
  { name: "Akamai", kind: "hosting", header: ["server-timing", /ak_p|cdn-cache; desc/i], cookie: /^(?:ak_bmsc|bm_sv|akacd_)/ },
  { name: "Google Cloud", kind: "hosting", header: ["via", /1\.1 google/i] },
  { name: "Firebase Hosting", kind: "hosting", file: /\/__\/firebase\// },
  { name: "Render", kind: "hosting", header: ["x-render-origin-server", /./] },
  { name: "Fly.io", kind: "hosting", header: ["fly-request-id", /./] },
  { name: "Railway", kind: "hosting", header: ["x-railway-request-id", /./] },
  { name: "Heroku", kind: "hosting", header: ["via", /vegur|heroku-router/i] },
  { name: "WP Engine", kind: "hosting", header: ["x-powered-by", /^wp engine/i] },
  { name: "Pantheon", kind: "hosting", header: ["x-pantheon-styx-hostname", /./] },
  { name: "Varnish", kind: "hosting", header: ["x-varnish", /./] },
  { name: "Hostinger", kind: "hosting", header: ["platform", /^hostinger$/i] },

  // Analytics
  { name: "Google Tag Manager", kind: "analytics", file: /googletagmanager\.com\/(?:gtm|ns)/, html: /googletagmanager\.com\/gtm\.js/ },
  { name: "Google Analytics", kind: "analytics", file: /google-analytics\.com|googletagmanager\.com\/gtag\/js/, html: /gtag\(\s*['"]config['"]\s*,\s*['"]G-/ },
  { name: "Plausible", kind: "analytics", file: /plausible\.io\/js/ },
  { name: "Fathom", kind: "analytics", file: /cdn\.usefathom\.com/ },
  { name: "Umami", kind: "analytics", file: /cloud\.umami\.is|\/umami\.js/ },
  { name: "Matomo", kind: "analytics", file: /matomo\.(?:js|php|cloud)|piwik\.js/, html: /_paq\.push/ },
  { name: "Microsoft Clarity", kind: "analytics", file: /clarity\.ms\/tag/, html: /clarity\.ms\/tag/ },
  { name: "Hotjar", kind: "analytics", file: /static\.hotjar\.com/, html: /static\.hotjar\.com/ },
  { name: "Mixpanel", kind: "analytics", file: /cdn\.mxpnl\.com/, html: /cdn\.mxpnl\.com/ },
  { name: "PostHog", kind: "analytics", file: /posthog\.com\/static/, html: /posthog\.init\(/ },
  { name: "Segment", kind: "analytics", file: /cdn\.segment\.com/, html: /cdn\.segment\.com\/analytics\.js/ },
  { name: "Amplitude", kind: "analytics", file: /cdn\.amplitude\.com/ },
  { name: "Vercel Analytics", kind: "analytics", file: /\/_vercel\/(?:insights|speed-insights)\// },
  { name: "Cloudflare Web Analytics", kind: "analytics", file: /static\.cloudflareinsights\.com/ },
  { name: "Adobe Analytics", kind: "analytics", file: /assets\.adobedtm\.com|omtrdc\.net/ },
  { name: "Yandex Metrica", kind: "analytics", file: /mc\.yandex\.ru/, html: /mc\.yandex\.ru\/metrika/ },

  // Advertising
  { name: "Meta Pixel", kind: "ads", file: /connect\.facebook\.net\/[^/]+\/fbevents/, html: /connect\.facebook\.net\/[^/]+\/fbevents\.js/ },
  { name: "Google Ads", kind: "ads", file: /googleadservices\.com|doubleclick\.net/, html: /['"]AW-\d{6,}['"]/ },
  { name: "Google AdSense", kind: "ads", file: /pagead2\.googlesyndication\.com/ },
  { name: "LinkedIn Insight", kind: "ads", file: /snap\.licdn\.com/, html: /snap\.licdn\.com\/li\.lms-analytics/ },
  { name: "TikTok Pixel", kind: "ads", html: /analytics\.tiktok\.com\/i18n\/pixel/ },
  { name: "HubSpot", kind: "ads", file: /js\.hs-(?:scripts|analytics|banner)\.(?:com|net)|js\.hsforms\.net/ },
  { name: "Mailchimp", kind: "ads", file: /chimpstatic\.com|list-manage\.com/ },

  // Fonts
  { name: "Google Fonts", kind: "fonts", file: /fonts\.(?:googleapis|gstatic)\.com/ },
  { name: "Adobe Fonts", kind: "fonts", file: /use\.typekit\.net|p\.typekit\.net/ },
  { name: "Font Awesome", kind: "fonts", file: /font-?awesome|kit\.fontawesome\.com/i },
  { name: "Fontshare", kind: "fonts", file: /api\.fontshare\.com/ },
  { name: "Material Icons", kind: "fonts", file: /family=Material(?:\+|%20)(?:Icons|Symbols)/ },

  // Styling and interface kits
  { name: "Tailwind CSS", kind: "styling", file: /cdn\.tailwindcss\.com|@tailwindcss\/browser/, html: /class="[^"]*\b(?:sm|md|lg):(?:flex|grid|hidden|block|px-|py-|p-|text-|w-|grid-cols-)[^"]*"/ },
  { name: "Bootstrap", kind: "styling", file: /\/bootstrap(?:@|\/|-)?(\d+\.\d+\.\d+)?[^/]*(?:\/(?:css|js|dist)\/[^/]*)?bootstrap(?:\.bundle)?(?:\.min)?\.(?:css|js)|\/bootstrap(?:\.bundle)?(?:\.min)?\.(?:css|js)/i },
  { name: "shadcn/ui", kind: "styling", html: /class="[^"]*\b(?:bg-primary text-primary-foreground|text-muted-foreground|bg-card text-card-foreground)\b/ },
  { name: "Radix UI", kind: "styling", html: /data-radix-|id="radix-/ },
  { name: "Material UI", kind: "styling", html: /class="[^"]*\bMui[A-Z]\w+-root\b/ },
  { name: "Chakra UI", kind: "styling", html: /class="[^"]*\bchakra-\w+/ },
  { name: "Ant Design", kind: "styling", html: /class="[^"]*\bant-(?:btn|layout|menu|row|col)\b/ },
  { name: "Bulma", kind: "styling", file: /\/bulma(?:@([\d.]+))?/ },
  { name: "Foundation", kind: "styling", file: /foundation(?:\.min)?\.(?:css|js)/ },
  { name: "Headless UI", kind: "styling", html: /data-headlessui-state|id="headlessui-/ },
  { name: "styled-components", kind: "styling", html: /<style[^>]+data-styled(?:-version)?="([\d.]+)?/ },
  { name: "Emotion", kind: "styling", html: /<style[^>]+data-emotion=/ },
  { name: "Lucide icons", kind: "styling", html: /class="lucide lucide-/ },

  // Libraries
  { name: "jQuery", kind: "library", file: /\/jquery(?:[-.@/](\d+\.\d+\.\d+))?(?:\/jquery)?(?:\.slim)?(?:\.min)?\.js/i },
  { name: "GSAP", kind: "library", file: /gsap(?:[@/](\d+\.\d+\.\d+))?|TweenMax/ },
  { name: "Swiper", kind: "library", file: /swiper(?:-bundle)?(?:@([\d.]+))?/i },
  { name: "Three.js", kind: "library", file: /three(?:@([\d.]+)|\.module|\.min)/ },
  { name: "AOS", kind: "library", file: /\/aos(?:@([\d.]+))?/ },
  { name: "Lottie", kind: "library", file: /lottie/i },
  { name: "Motion or Framer Motion", kind: "library", html: /data-projection-id=|data-framer-appear-id/ },
  { name: "Slick", kind: "library", file: /slick(?:\.min)?\.js|slick-carousel/ },
  { name: "D3", kind: "library", file: /\/d3(?:@|\.v)?(\d+)?(?:\.min)?\.js/ },

  // Help and contact
  { name: "Intercom", kind: "support", file: /widget\.intercom\.io/, html: /widget\.intercom\.io/ },
  { name: "Zendesk", kind: "support", file: /static\.zdassets\.com/ },
  { name: "Crisp", kind: "support", file: /client\.crisp\.chat/, html: /client\.crisp\.chat/ },
  { name: "Tawk.to", kind: "support", file: /embed\.tawk\.to/, html: /embed\.tawk\.to/ },
  { name: "Calendly", kind: "support", file: /assets\.calendly\.com|calendly\.com\/[\w-]+/ },
  { name: "Typeform", kind: "support", file: /embed\.typeform\.com/ },
  { name: "Freshchat", kind: "support", file: /wchat\.freshchat\.com/ },

  // Payments
  { name: "Stripe", kind: "payments", file: /js\.stripe\.com/ },
  { name: "Razorpay", kind: "payments", file: /checkout\.razorpay\.com/ },
  { name: "PayPal", kind: "payments", file: /paypal\.com\/sdk|paypalobjects\.com/ },
  { name: "Paddle", kind: "payments", file: /cdn\.paddle\.com/ },
  { name: "Gumroad", kind: "payments", file: /gumroad\.com\/js/ },

  // Media and maps
  { name: "YouTube", kind: "media", file: /youtube(?:-nocookie)?\.com\/embed/ },
  { name: "Vimeo", kind: "media", file: /player\.vimeo\.com/ },
  { name: "Google Maps", kind: "media", file: /maps\.(?:googleapis|google)\.com|google\.com\/maps\/embed/ },
  { name: "OpenStreetMap", kind: "media", file: /openstreetmap\.org\/export|tile\.openstreetmap\.org/ },
  { name: "Mapbox", kind: "media", file: /api\.mapbox\.com|mapbox-gl/ },
  { name: "Cloudinary", kind: "media", file: /res\.cloudinary\.com/ },
  { name: "imgix", kind: "media", file: /\.imgix\.net/ },

  // Consent, protection, monitoring
  { name: "OneTrust", kind: "consent", file: /cdn\.cookielaw\.org|onetrust/ },
  { name: "Cookiebot", kind: "consent", file: /consent\.cookiebot\.(?:com|eu)/ },
  { name: "CookieYes", kind: "consent", file: /cdn-cookieyes\.com/ },
  { name: "Usercentrics", kind: "consent", file: /usercentrics\.eu/ },
  { name: "reCAPTCHA", kind: "security", file: /google\.com\/recaptcha|gstatic\.com\/recaptcha/ },
  { name: "hCaptcha", kind: "security", file: /hcaptcha\.com/ },
  { name: "Cloudflare Turnstile", kind: "security", file: /challenges\.cloudflare\.com\/turnstile/ },
  { name: "Sentry", kind: "monitoring", file: /browser\.sentry-cdn\.com|js\.sentry-cdn\.com/, html: /name="sentry-trace"/ },
  { name: "New Relic", kind: "monitoring", file: /js-agent\.newrelic\.com/, html: /NREUM\|\|\(NREUM=/ },
  { name: "Datadog", kind: "monitoring", file: /datadoghq-browser-agent\.com/ },
];

