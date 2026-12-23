/* Public command snapshots: TTS 89c15fb, Music b66e1ac and Helper 5f15888.
 * Keep names and subcommands aligned with tests/fixtures/command-registration.json. */
(function () {
  "use strict";

  // Public Discord leaf paths and argument order from the 4 December 2026 registration.
  const nestedCommandSyntax = {
    helper: {
      "/premium": ["/premium activate"],
      "/privacy": [
        "/privacy data",
        "/privacy erase",
        "/privacy welcome-dms <receive>",
        "/privacy delete-tag <name>",
        "/privacy delete-suggestion <id>",
      ],
    },
    music: {
      "/premium": ["/premium activate"],
    },
    tts: {
      "/birthday": [
        "/birthday set <day> <month>",
        "/birthday clear",
        "/birthday show",
      ],
      "/premium": [
        "/premium info",
        "/premium activate",
        "/premium deactivate",
      ],
      "/voice": [
        "/voice set <model> [speed] [engine]",
        "/voice config",
        "/voice list",
        "/voice favorite <model>",
        "/voice unfavorite <model>",
        "/voice favorites",
        "/voice recent",
        "/voice browse [query] [locale] [engine]",
        "/voice reset",
        "/voice detection <active>",
        "/voice opt-out",
        "/voice opt-in",
        "/voice preview [model] [engine]",
        "/voice nickname [name]",
        "/voice effect <effect>",
      ],
      "/config": [
        "/config tts-channel <channel>",
        "/config auto-read <active>",
        "/config max-chars <value>",
        "/config rate-limit <value>",
        "/config role [role]",
        "/config priority-role [role]",
        "/config blocked-role [role]",
        "/config enabled <active>",
        "/config x-said <active>",
        "/config auto-join <active>",
        "/config read-bots <active>",
        "/config voice-channel-reading <active>",
        "/config anti-spam <active>",
        "/config streaks <active>",
        "/config soundboard <active>",
        "/config vote-reminders <active>",
        "/config greet <active>",
        "/config greet-language <language>",
        "/config default-voice <model>",
        "/config language <locale>",
        "/config show",
        "/config reset",
        "/config block-word add <word>",
        "/config block-word remove <word>",
      ],
      "/game": [
        "/game play",
        "/game stop",
        "/game list",
        "/game leaderboard",
        "/game stats",
      ],
      "/pronunciation": [
        "/pronunciation add [term] [say]",
        "/pronunciation remove <term>",
        "/pronunciation list",
      ],
      "/privacy": [
        "/privacy erase",
      ],
      "/transcribe": [
        "/transcribe start [language]",
        "/transcribe stop",
        "/transcribe revoke",
      ],
      "/server-pronunciation": [
        "/server-pronunciation add [term] [say]",
        "/server-pronunciation remove <term>",
        "/server-pronunciation list",
      ],
      "/queue": [
        "/queue show",
        "/queue remove <id>",
        "/queue clear",
        "/queue skip",
        "/queue pause",
        "/queue resume",
      ],
      "/translate": [
        "/translate text <text> [locale]",
        "/translate language <locale>",
        "/translate speak-language <locale>",
        "/translate status",
        "/translate enable",
        "/translate disable",
        "/translate clear",
        "/translate map-add <source> <destination> <locale>",
        "/translate map-remove <source>",
        "/translate map-list",
        "/translate preview <text> <locale>",
        "/translate opt-out <active>",
      ],
    },
  };

  const nestedSyntax = command => nestedCommandSyntax[command.product]?.[command.name] ?? [];
  const optionalRootSyntax = {
    "helper": {
      "/language": "/language [locale]",
      "/setup": "/setup [security] [support] [events] [community] [automate] [insights]",
      "/warn": "/warn <user> [reason]",
      "/violation": "/violation <user> <rule> [details]",
      "/kick": "/kick <user> [reason]",
      "/ban": "/ban <user> [reason]",
      "/timeout": "/timeout <user> [seconds] [reason]",
      "/tempban": "/tempban <user> <duration> [reason]",
      "/softban": "/softban <user> [reason]",
      "/afk": "/afk [reason]",
      "/remind": "/remind <time> <text> [repeat]",
      "/rank": "/rank [user]",
      "/crypto": "/crypto <coins> [currency]",
      "/gas": "/gas [network]",
      "/embed": "/embed <title> <description> [color] [footer]",
      "/giveaway-start": "/giveaway-start <prize> <duration> [winners] [required_role]",
      "/gstart": "/gstart <prize> <duration> [winners] [required_role]",
      "/poll": "/poll <question> <option1> <option2> [option3] [option4] [option5] [duration]",
      "/workflow-create": "/workflow-create <name> [reply] [emoji] [contains]",
      "/ticket-config": "/ticket-config [staff_role] [transcript_channel] [sla_minutes]",
      "/ticket-update": "/ticket-update [priority] [category] [note]",
      "/rolepanel": "/rolepanel <title> <role1> [role2] [role3] [role4] [role5]",
      "/quarantine": "/quarantine <user> [reason]",
      "/join-gate": "/join-gate <enabled> [role] [min_age_days]",
      "/lockdown": "/lockdown [reason]",
      "/anti-raid": "/anti-raid <enabled> [joins] [window_seconds] [incident_minutes]",
      "/anti-nuke": "/anti-nuke <enabled> [actions] [window_seconds]",
      "/event-create": "/event-create <name> <start> <location> [end] [description] [capacity]",
      "/event-edit": "/event-edit <event_id> [name] [start] [end] [location] [description]"
    },
    "tts": {
      "/joke": "/joke <language> <laughter> [engine]",
      "/rizz": "/rizz <language> <engine> [sound]",
      "/sound": "/sound [name]",
      "/randomizer": "/randomizer <language> <engine> [amount] [options]"
    },
    "music": {
      "/play": "/play [station]",
      "/volume": "/volume [level]",
      "/sleep": "/sleep [minutes] [cancel]",
      "/library": "/library [page] [remove] [clear]",
      "/privacy": "/privacy [enabled] [visible] [erase]",
      "/radio-mode": "/radio-mode [mode] [channel]",
      "/skip-settings": "/skip-settings [access] [mode] [majority-scope] [add-role] [remove-role] [clear-roles]"
    }
  };

  function syntaxVariants(command) {
    const nested = nestedSyntax(command);
    if (nested.length) return nested;
    const variant = optionalRootSyntax[command.product]?.[command.name.split(" ")[0]];
    return variant ? [variant] : [];
  }

  function matchesSyntax(variant, query) {
    if (!query.includes(" ")) return false;
    const lower = variant.toLowerCase();
    if (lower.includes(query)) return true;
    const words = lower.replace(/[<>\[\]]/g, "").split(/\s+/);
    return query.split(/\s+/).every(term => words.includes(term.split(":")[0]));
  }

  const ttsCommands = [
    ["/invite","Get the link to add Vozen to another server.","start","Free",""],
    ["/vote","Get the link to vote for Vozen on top.gg. Each vote gives 24 hours of Plus, up to 4 times in 30 days.","help","Free",""],
    ["/help","Show Vozen's command list in Discord.","help","Free",""],
    ["/join","Join your current voice channel.","start","Free",""],
    ["/leave","Leave the voice channel.","start","Free",""],
    ["/tts <text>","Read a message out loud with your selected voice.","start","Free","Voice channel required"],
    ["/tts-file <text>","Create a private audio file from short text without joining a call.","start","Free","Max 500 characters"],
    ["/skip","Skip the audio currently playing.","start","Free",""],
    ["/queue","View or manage the privacy-safe playback queue.","start","Free","show · remove · clear · skip · pause · resume"],
    ["/shut-up","Stop Vozen speaking now and clear the whole queue.","start","Free",""],
    ["/laugh","Make Vozen laugh out loud in your current voice.","start","Free",""],
    ["/joke <language> <laughter>","Tell a short joke in the language you choose.","fun","Free",{
      en:"Laughter required (true or false) · optional engine",
      pt:"laughter obrigatório (true ou false) · engine opcional",
    }],
    ["/rizz <language> <engine>","Drop a pickup line in the language you choose.","fun","Plus / Premium",{
      en:"Needs personal Plus or server Premium. Optional sound.",
      pt:"Requer Plus pessoal ou Premium no servidor. A opção sound é facultativa.",
      es:"Requiere Plus personal o Premium en el servidor. El sonido es opcional.",
      fr:"Nécessite Plus personnel ou Premium sur le serveur. Le son est facultatif.",
      de:"Erfordert persönliches Plus oder Premium auf dem Server. Der Sound ist optional.",
      tr:"Kişisel Plus veya sunucu Premium gerekir. Ses isteğe bağlıdır.",
      ar:"يتطلب Plus شخصيًا أو Premium على الخادم. الصوت اختياري.",
      zh:"需要個人 Plus 或伺服器 Premium。音效可省略。",
      ru:"Требуется личный Plus или Premium на сервере. Звук необязателен.",
      ko:"개인 Plus 또는 서버 Premium이 필요합니다. 소리는 선택 사항입니다.",
    }],
    ["/sound","Play a sound clip in the voice channel.","start","Free",{
      en:"Optional name · lists sounds when omitted",
      pt:"name opcional · lista os sons se omitido",
    }],
    ["/8-ball <question> <language> <engine>","Ask the magic 8-ball a yes/no question.","fun","Free",""],
    ["/fortune <language> <engine>","Read a fortune out loud.","fun","Free",""],
    ["/cast","Randomly cast everyone in your voice call and reveal the result.","fun","Free","Voice channel required"],
    ["/fact <language> <engine>","Tell a random fun fact.","fun","Free",""],
    ["/wyr <language> <engine>","Ask a would-you-rather question.","fun","Free",""],
    ["/birthday","Set, show or clear your birthday greeting.","fun","Free","set · clear · show"],
    ["/privacy","Manage your personal data and opt-out preferences.","settings","Free","erase"],
    ["/translate","Configure opt-in text translation.","settings","Free",{
      en:"text (required text, optional locale) · preview (required text and locale, Manage Server) · Both require a translation provider · speak-language saves a preference that is not used during playback · language · status · enable · disable · clear · map-add · map-remove · map-list · opt-out",
      pt:"text (text obrigatório, locale opcional) · preview (text e locale obrigatórios, Gerir Servidor) · Ambos precisam de um fornecedor de tradução · speak-language guarda uma preferência que não é usada na reprodução · language · status · enable · disable · clear · map-add · map-remove · map-list · opt-out",
    }],
    ["/top-speakers","See who Vozen has read the most, with daily streaks.","stats","Free",""],
    ["/server-stats","View server messages, top talkers and game stats.","stats","Free","Free preview","Optional Premium features; base access remains available without Premium."],
    ["/premium","Check Premium status or activate a server licence.","premium","Free","info · activate · deactivate"],
    ["/transcribe","Start or stop live voice transcription for consenting speakers.","premium","Varies by action",{
      en:"Start requires Manage Server and personal Plus or server Premium. Stop requires Manage Server. Anyone can revoke their own consent.",
      pt:"Iniciar exige Gerir Servidor e Plus pessoal ou Premium no servidor. Parar exige Gerir Servidor. Qualquer pessoa pode retirar o próprio consentimento.",
      es:"Iniciar requiere Gestionar servidor y Plus personal o Premium en el servidor. Detener requiere Gestionar servidor. Cualquiera puede retirar su consentimiento.",
      fr:"Le démarrage nécessite Gérer le serveur et Plus personnel ou Premium sur le serveur. L’arrêt nécessite Gérer le serveur. Chacun peut retirer son propre consentement.",
      de:"Zum Starten sind Server verwalten und persönliches Plus oder Server-Premium nötig. Zum Stoppen ist Server verwalten nötig. Alle können ihre eigene Einwilligung widerrufen.",
      tr:"Başlatmak için Sunucuyu Yönet yetkisi ve kişisel Plus veya sunucu Premium gerekir. Durdurmak için Sunucuyu Yönet yetkisi gerekir. Herkes kendi onayını geri çekebilir.",
      ar:"يتطلب البدء إذن إدارة الخادم واشتراك Plus شخصيًا أو Premium على الخادم. يتطلب الإيقاف إذن إدارة الخادم. يمكن لأي شخص سحب موافقته.",
      zh:"開始需要「管理伺服器」權限及個人 Plus 或伺服器 Premium。停止需要「管理伺服器」權限。任何人都可以撤回自己的同意。",
      ru:"Для начала нужны право «Управлять сервером» и личный Plus или Premium на сервере. Для остановки нужно право «Управлять сервером». Каждый может отозвать своё согласие.",
      ko:"시작하려면 서버 관리 권한과 개인 Plus 또는 서버 Premium이 필요합니다. 중지하려면 서버 관리 권한이 필요합니다. 누구나 자신의 동의를 철회할 수 있습니다.",
    }],
    ["/voice","Manage your personal voice, language, engine and effects.","settings","Free","set · config · list · favorite · unfavorite · favorites · recent · browse · reset · detection · opt-out · opt-in · preview · nickname · effect","Optional Premium features; base access remains available without Premium."],
    ["/config","Manage server-wide Vozen settings.","settings","Admin","tts-channel · auto-read · max-chars · rate-limit · role · priority-role · blocked-role · enabled · x-said · auto-join · read-bots · voice-channel-reading · anti-spam · streaks · soundboard · vote-reminders · greet · greet-language · default-voice · language · show · reset · block-word add · block-word remove"],
    ["/setup","Configure the text channel, auto-read and voice permissions in one guided step.","start","Admin",""],
    ["/stats","Show Vozen bot statistics.","stats","Admin",""],
    ["/uptime","See how long Vozen has been online.","stats","Free",""],
    ["/bot-stats","Show public servers, voice sessions and uptime.","stats","Free",""],
    ["/game","Start a voice or text minigame with the server.","fun","Free","play · stop · list · leaderboard · stats","Optional Premium features; base access remains available without Premium."],
    ["/pronunciation","Teach Vozen how to say a word in your messages.","settings","Free","add · remove · list"],
    ["/server-pronunciation","Manage pronunciations for everyone in the server.","settings","Admin","add · remove · list","Optional Premium features; base access remains available without Premium."],
    ["/randomizer <language> <engine>","Pick one option at random and say it out loud.","fun","Free",{
      en:"options uses the first 50 non-empty comma-separated choices (1000 characters total) and takes precedence over amount · without options, amount (2–5) opens a form (120 characters per choice) · leave both blank to choose a count",
      pt:"options usa as primeiras 50 escolhas não vazias separadas por vírgulas (1000 caracteres no total) e tem prioridade sobre amount · sem options, amount (2–5) abre um formulário (120 caracteres por escolha) · deixa ambos vazios para escolher a quantidade",
    }],
    ["Speak","Read a selected message out loud.","help","Free","Message context menu"],
    ["Translate","Translate a selected message.","help","Free","Message context menu"],
    ["Transcribe voice message","Transcribe a selected voice message.","help","Free","Message context menu","Free: up to 8 MiB and 60 seconds. Eligible paid plans: up to 20 MiB and 120 seconds."],
    ["/redeem <code>","Redeem a Vozen gift code.","premium","Free",""],
  ].map(([name, description, category, access, usage, premiumExtras]) => ({ product: "tts", name, description, category, access, usage, premiumExtras }));

  const premiumActivationUsage = {
    en: "Follow the private link and select Activate Premium in Your account. Requires Manage Server and a free licence on an active Vozen Premium pass.",
    pt: "Abre a ligação privada e escolhe Ativar Premium em A tua conta. Precisas de Gerir Servidor e de uma licença livre num passe Vozen Premium ativo.",
  };
  const eventIdUsage = {
    en:"Copy the full event_id from /event-list",
    pt:"Copia o event_id completo a partir de /event-list",
  };
  const helperCommands = [
    ["/ping","Check Helper latency","utilities","Free","","",""],
    ["/language","View or set the Helper language","utilities","Admin","","MANAGE_GUILD",""],
    ["/help","Show Helper modules","utilities","Free","","",""],
    ["/setup","Get the dashboard link to turn on Helper features in this server","utilities","Admin","","MANAGE_GUILD",""],
    ["/modules","Show enabled Helper modules","utilities","Free","","",""],
    ["/status","Show Helper setup and health status","utilities","Free","","",""],
    ["/dashboard","Open the Helper dashboard","utilities","Free","","",""],
    ["/plan","Show the active Vozen plan","utilities","Free","","",""],
    ["/premium","Manage Vozen Premium on this server","utilities","Admin",premiumActivationUsage,"MANAGE_GUILD",""],
    ["/privacy","Your Helper data: export, erase, welcome DMs and your own content","utilities","Free",{
      en:"data · erase · welcome-dms · delete-tag · delete-suggestion",
      pt:"data · erase · welcome-dms · delete-tag · delete-suggestion",
    },"",""],
    ["/permissions","Show the Helper Permission Passport","utilities","Free","","",""],
    ["/cases","List recent moderation cases","management","Admin","","MODERATE_MEMBERS",""],
    ["/modlogs <user>","Show a member's moderation history","management","Admin","","MODERATE_MEMBERS",""],
    ["/warn <user>","Create a moderation warning","management","Admin","","MODERATE_MEMBERS",""],
    ["/violation <user> <rule>","Record a policy violation","management","Admin","","MODERATE_MEMBERS",""],
    ["/note <user> <content>","Add a moderation note","management","Admin","","MODERATE_MEMBERS",""],
    ["/reason <case> <reason>","Update a case reason","management","Admin","","MODERATE_MEMBERS",""],
    ["/kick <user>","Kick a member","management","Admin","","KICK_MEMBERS",""],
    ["/ban <user>","Ban a member","management","Admin","","BAN_MEMBERS",""],
    ["/timeout <user>","Timeout a member","management","Admin","","MODERATE_MEMBERS",""],
    ["/tempban <user> <duration>","Temporarily ban a member; automatically unban after the duration","management","Admin","","BAN_MEMBERS",""],
    ["/softban <user>","Ban and immediately unban a member to clear recent messages","management","Admin",{
      en:"Deletes the member's messages from the last 24 hours",
      pt:"Apaga as mensagens do membro das últimas 24 horas",
    },"BAN_MEMBERS",""],
    ["/untimeout <user>","Remove a member timeout","management","Admin","","MODERATE_MEMBERS",""],
    ["/unban <user_id>","Unban a user","management","Admin","","BAN_MEMBERS",""],
    ["/purge <count>","Delete recent messages","management","Admin","","MANAGE_MESSAGES",""],
    ["/afk","Set or clear your AFK status","community","Free","","",""],
    ["/remind <time> <text>","Create a durable reminder","utilities","Free","","",""],
    ["/tag <name>","Show a saved tag","management","Free","","",""],
    ["/tags","List saved tags","management","Free","","",""],
    ["/birthday-set <month> <day>","Save your birthday day and month","community","Free","","",""],
    ["/birthday-remove","Remove your saved birthday","community","Free","","",""],
    ["/tag-set <name> <content>","Create or update a tag","management","Admin","","MANAGE_GUILD",""],
    ["/tag-delete <name>","Delete a tag","management","Admin","","MANAGE_GUILD",""],
    ["/rank","Show a member's XP rank","community","Free","","","Premium unlocks custom rank-card styling; the default rank card is free."],
    ["/leaderboard","Show the XP leaderboard","community","Free","","",""],
    ["/leaderboard-privacy <show>","Choose whether you appear on this server's leaderboards and rank cards","community","Free","","",""],
    ["/achievements","Show your community achievements","community","Free","","",""],
    ["/serverstats","Show basic server statistics","insights","Free","","",""],
    ["/crypto <coins>","Show read-only CoinGecko prices","utilities","Free","","",""],
    ["/gas","Show a read-only gas price from an approved RPC","utilities","Free","","",""],
    ["/search <provider> <query>","Search an approved knowledge provider","utilities","Free","","",""],
    ["/emojis","List this server's custom emojis","utilities","Free","","",""],
    ["/invites","Show current server invite usage","management","Admin","","MANAGE_GUILD",""],
    ["/shop","Browse and buy community rewards","community","Free","","",""],
    ["/balance","Show your community balance","community","Free","","",""],
    ["/daily","Claim your daily community reward","community","Free","","",""],
    ["/work","Claim a cooldown-based community work reward","community","Free","","",""],
    ["/economy-top","Show the richest community members","community","Free","","",""],
    ["/temp-channel","Set up the Creator Channel for temporary voice rooms","utilities","Admin","","MANAGE_CHANNELS",""],
    ["/embed <title> <description>","Publish a safe embed in this channel (staff)","utilities","Admin","","MANAGE_MESSAGES",""],
    ["/starboard-set <channel>","Configure the starboard channel (staff)","community","Admin","","MANAGE_GUILD",""],
    ["/suggest <text>","Submit a community suggestion","community","Free","","",""],
    ["/suggestion <id> <status>","Review a community suggestion (staff)","community","Admin","","MANAGE_MESSAGES",""],
    ["/giveaway-start <prize> <duration>","Start a durable giveaway (staff)","community","Admin","","MANAGE_GUILD",""],
    ["/gstart <prize> <duration>","Legacy alias for giveaway-start","community","Admin","","MANAGE_GUILD",""],
    ["/giveaway-end <id>","End a giveaway now (staff)","community","Admin","","MANAGE_GUILD",""],
    ["/gend <id>","Legacy alias for giveaway-end","community","Admin","","MANAGE_GUILD",""],
    ["/giveaway-list","List active giveaways","community","Free","","",""],
    ["/glist","Legacy alias for giveaway-list","community","Free","","",""],
    ["/greroll <id>","Reroll a finished giveaway","community","Admin","","MANAGE_GUILD",""],
    ["/poll <question> <option1> <option2>","Create a multi-choice poll","community","Free","","",""],
    ["/workflow-create <name>","Create a bounded message automation (staff)","management","Admin","","MANAGE_GUILD","Free: 3 workflows per server. Premium: 25. Server-configured limits may be lower."],
    ["/workflow-list","List message automations","management","Free","","",""],
    ["/workflow-dry-run <id> <message>","Preview a workflow without executing it (staff)","management","Admin","","MANAGE_GUILD",""],
    ["/workflow-toggle <id> <enabled>","Enable or disable a workflow immediately (staff)","management","Admin","","MANAGE_GUILD",""],
    ["/workflow-delete <id>","Delete a message automation (staff)","management","Admin","","MANAGE_GUILD",""],
    ["/ticket-panel","Create a support ticket panel","support","Admin","","MANAGE_CHANNELS","Free: 1 ticket panel per server. Premium: 10."],
    ["/ticket-config","Configure ticket routing, transcripts and SLA (staff)","support","Admin","","MANAGE_CHANNELS",""],
    ["/ticket-update","Update ticket category, priority or internal note","support","Admin","","MANAGE_CHANNELS",""],
    ["/ticket-rate <score>","Rate a closed support ticket","support","Free","","",""],
    ["/rolepanel <title> <role1>","Create a self-role panel","community","Admin","","MANAGE_ROLES","Free: 3 role panels per server. Premium: 25."],
    ["/slowmode <seconds>","Set channel slowmode","management","Admin","","MANAGE_CHANNELS",""],
    ["/userinfo <user>","Show basic user information","utilities","Free","","",""],
    ["/quarantine <user>","Remove a member's roles and quarantine them","protection","Admin","","MODERATE_MEMBERS and MANAGE_ROLES",""],
    ["/unquarantine <user>","Restore a quarantined member's roles","protection","Admin","","MODERATE_MEMBERS and MANAGE_ROLES",""],
    ["/join-gate <enabled>","Configure the bounded new-member join gate","protection","Admin","","MANAGE_ROLES",""],
    ["/verify-panel","Post the verification panel using the configured join gate","protection","Admin","","MANAGE_GUILD",""],
    ["/lockdown","Lock text channels for @everyone","protection","Admin","","MANAGE_CHANNELS",""],
    ["/unlock","Remove the Helper lockdown from text channels","protection","Admin","","MANAGE_CHANNELS",""],
    ["/anti-raid <enabled>","Configure the bounded join-burst anti-raid response","protection","Admin","","MANAGE_GUILD",""],
    ["/security-mode <shadow>","Enable or disable shadow mode for high-risk security responses","protection","Admin","","MANAGE_GUILD",""],
    ["/anti-nuke <enabled>","Configure the audit-log destructive-action guard","protection","Admin","","MANAGE_GUILD",""],
    ["/event-create <name> <start> <location>","Create a native Discord scheduled event","community","Admin","","CREATE_EVENTS",""],
    ["/event-list","List native Discord scheduled events","community","Free","","",""],
    ["/event-edit <event_id>","Edit a native Discord scheduled event","community","Admin",eventIdUsage,"MANAGE_EVENTS",""],
    ["/event-register <event_id>","Register yourself for a native Discord scheduled event","community","Free",eventIdUsage,"",""],
    ["/event-unregister <event_id>","Remove yourself from a scheduled event","community","Free",eventIdUsage,"",""],
    ["/event-checkin <event_id>","Check yourself in to a registered scheduled event","community","Free",eventIdUsage,"",""],
    ["/event-attendees <event_id>","List registrations for a scheduled event","community","Admin",eventIdUsage,"CREATE_EVENTS",""],
    ["/event-cancel <event_id>","Cancel a native Discord scheduled event","community","Admin",eventIdUsage,"MANAGE_EVENTS",""],
  ].map(([name, description, category, access, usage, permission, premiumExtras]) => ({ product: "helper", name, description, category, access, usage, permission, premiumExtras }));

  const musicSkipPolicy = {
    en:"Plus or server Premium can start a skip vote or skip immediately when the server policy allows. Eligible Free listeners can join an existing majority vote.",
    pt:"O Plus ou o Premium do servidor permitem iniciar uma votação ou saltar de imediato se as regras do servidor o permitirem. Ouvintes Free elegíveis podem participar numa votação por maioria já iniciada.",
    es:"Plus personal o Premium en el servidor permiten iniciar una votación u omitir una pista inmediatamente si la configuración lo permite. Los oyentes elegibles del plan Free pueden participar en una votación por mayoría ya iniciada.",
    fr:"Avec Plus personnel ou Premium sur le serveur, il est possible de lancer un vote ou de passer directement un titre selon les règles du serveur. Les auditeurs Free éligibles peuvent participer à un vote majoritaire en cours.",
    de:"Persönliches Plus oder Server-Premium erlauben eine Abstimmung oder das sofortige Überspringen, wenn die Serverregeln es zulassen. Berechtigte Free-Hörer können an einer laufenden Mehrheitsabstimmung teilnehmen.",
    tr:"Kişisel Plus veya sunucu Premium, sunucu kurallarına bağlı olarak atlama oylaması başlatmayı veya parçayı hemen atlamayı sağlar. Uygun Free dinleyiciler devam eden çoğunluk oylamasına katılabilir.",
    ar:"يتيح Plus الشخصي أو Premium على الخادم بدء تصويت للتخطي أو التخطي فورًا إذا سمحت قواعد الخادم بذلك. يمكن لمستمعي Free المؤهلين الانضمام إلى تصويت أغلبية جارٍ.",
    zh:"在伺服器規則允許時，個人 Plus 或伺服器 Premium 可以發起跳過投票或立即跳過曲目。符合資格的 Free 聽眾可以參加已開始的多數決投票。",
    ru:"Личный Plus или Premium на сервере позволяют начать голосование или сразу пропустить трек, если это разрешено правилами сервера. Слушатели Free, имеющие право голоса, могут участвовать в уже начатом голосовании большинства.",
    ko:"서버 규칙에서 허용하면 개인 Plus 또는 서버 Premium으로 건너뛰기 투표를 시작하거나 즉시 건너뛸 수 있습니다. 자격을 갖춘 Free 청취자도 진행 중인 다수결 투표에 참여할 수 있습니다.",
  };

  const radioModeUsage = {
    en: "mode (session / always / auto_join) · channel. Switching to 24/7 as Free requires a current Top.gg vote when vote checks are enabled. Plus and server Premium bypass the 24/7 vote check. Auto-join requires server Premium when plan checks are enabled, plus a fixed voice channel and a notification text channel.",
    pt: "mode (session / always / auto_join) · channel. O plano Free precisa de um voto válido no Top.gg para mudar para 24/7 se a verificação de votos estiver ativa. O Plus e o Premium do servidor dispensam o voto para o 24/7. O Auto-join exige Premium no servidor se a verificação de planos estiver ativa, além de um canal de voz fixo e de um canal de texto para notificações.",
  };
  const musicCommands = [
    ["/play","Start a Vozen station","playback","Free","station","","My Station requires Premium; Plus or Premium increases station-change allowances."],
    ["/station <station>","Switch stations","playback","Free","station (required)","","My Station requires Premium; Plus or Premium increases station-change allowances."],
    ["/nowplaying","Show the current track and credits","playback","Free",""],
    ["/pause","Pause the station","playback","Free",""],
    ["/resume","Resume the station","playback","Free",""],
    ["/skip","Skip or vote to skip the current track","playback","Varies by action",musicSkipPolicy,"",""],
    ["/stop","Stop the station and leave the voice channel","playback","Free",""],
    ["/volume","View or set the playback volume","playback","Free","level (0–100)","","Viewing the volume is free; changing the call volume requires Premium on this server."],
    ["/sleep","View, set or cancel the sleep timer","playback","Free","minutes (1–720) · cancel"],
    ["/panel","Show a fresh player panel","playback","Free",""],
    ["/like","Like this recording","library","Free",""],
    ["/dislike","Dislike this recording","library","Free",""],
    ["/library","View or remove your ratings in this server","library","Free","page · remove · clear"],
    ["/profile","View your time-in-call profile","stats","Free",""],
    ["/leaderboard","View this server's opted-in leaderboard","stats","Free",""],
    ["/privacy","Control your server listening statistics","settings","Free","enabled · visible · erase"],
    ["/radio-mode","Choose how Music behaves in empty calls","settings","Admin",radioModeUsage,"MANAGE_GUILD","Auto-join and setting a fixed voice channel require server Premium when plan checks are enabled."],
    ["/skip-settings","View or change this server's skip settings","settings","Admin","access · mode · majority-scope · add-role · remove-role · clear-roles","MANAGE_GUILD",""],
    ["/settings","Open this server's Music settings","settings","Free",""],
    ["/premium","Open the Premium activation page for this server","settings","Admin",premiumActivationUsage,"MANAGE_GUILD",""],
    ["/help","Show Music commands","help","Free",""],
    ["/support","Get Vozen support","help","Free",""],
    ["/invite","Add Vozen Music to a server","help","Free",""],
    ["/feedback","Find where to send feedback","help","Free",""]
  ].map(([name, description, category, access, usage, permission, premiumExtras]) => ({ product: "music", name, description, category, access, usage, permission, premiumExtras }));

  const catalogue = {
    tts: {
      label: "Vozen TTS",
      search: "Try setup, voice or games",
      note: "Choose a category above or scan the complete TTS command set below.",
      contract: "Every command is registered from the Rust contract used by the live bot.",
      commands: ttsCommands,
      groups: [
        ["start", "Start & voice", "Get Vozen into a call and control the queue."],
        ["fun", "Fun & games", "Make the voice channel playful."],
        ["stats", "Stats & activity", "See what your server is saying."],
        ["settings", "Settings & privacy", "Shape Vozen around your server."],
        ["premium", "Premium", "Extra engines and server-wide upgrades."],
        ["help", "Help & community", "Find support and share Vozen."],
      ],
      steps: [["/setup", "Configure the server once"], ["/join", "Join your current voice channel"], ["/tts", "Say something out loud"]],
      action: "Add Vozen TTS to Discord",
      href: typeof window.vozenTtsInstallHref === "function"
        ? (window.vozenTtsInstallHref("commands") || "/dashboard?add=1")
        : "/dashboard?add=1",
      external: false,
    },
    music: {
      label: "Vozen Music",
      search: "Try play, station or volume",
      note: "Browse the complete Music command set.",
      contract: "Music commands follow the bot's registered Rust definitions.",
      commands: musicCommands,
      groups: [
        ["playback", "Playback", "Start a station and control playback."],
        ["library", "Your library", "Rate recordings and manage your preferences."],
        ["stats", "Stats & activity", "See your opted-in listening activity."],
        ["settings", "Settings & privacy", "Manage your server and privacy preferences."],
        ["help", "Help & community", "Get support and share Music."],
      ],
      steps: [["/play", "Start a station"], ["/station", "Choose your soundtrack"], ["/panel", "Open playback controls"]],
      action: "Explore Vozen Music",
      href: "../music/",
      external: false,
    },
    helper: {
      label: "Vozen Helper",
      search: "Try protection, ticket or workflow",
      note: "Choose a category above or explore Helper's current command contract.",
      contract: "Helper commands are exported from the Rust contract used by the live Helper.",
      commands: helperCommands,
      groups: [
        ["protection", "Protection", "Review safety settings before they act in Discord."],
        ["community", "Community", "Run healthy community tools and events."],
        ["support", "Support", "Set up private, auditable support conversations."],
        ["management", "Management", "Moderate, audit and automate the server."],
        ["utilities", "Utilities", "Use small tools that keep work moving."],
        ["insights", "Insights", "See an at-a-glance server activity summary."],
      ],
      steps: [["/help", "See the server tools available to you"], ["/anti-raid", "Review your protection controls"], ["/ticket-panel", "Publish support when your server needs it"]],
      action: "Open Vozen Helper",
      href: "../helper/",
      external: false,
    },
  };

  const groupsEl = document.getElementById("commandGroups");
  const search = document.getElementById("commandSearch");
  const result = document.getElementById("commandResults");
  const filtersEl = document.getElementById("commandFilters");
  const productButtons = [...document.querySelectorAll("[data-command-product]")];
  const simple = Boolean(document.querySelector("[data-command-simple]"));
  if (simple) document.body.classList.add("commands-calm");
  const asideTitle = document.getElementById("commandAsideTitle");
  const asideSteps = document.getElementById("commandAsideSteps");
  const asideCta = document.getElementById("commandAsideCta");
  const asideNote = document.getElementById("commandAsideNote");
  let product = "tts";
  let activeFilter = "all";

  const locale = () => {
    try {
      const value = document.documentElement.dataset.vozenLocale || sessionStorage.getItem("vozen.visitLang") || "en";
      return window.VOZEN_I18N && window.VOZEN_I18N[value] ? value : "en";
    } catch (_) { return "en"; }
  };
  const interpolate = (value, variables) => String(value).replace(/\{(\w+)\}/g, (_, key) => String(variables?.[key] ?? `{${key}}`));
  const t = (key, fallback, variables) => {
    const dictionary = window.VOZEN_I18N || {};
    const value = dictionary[locale()]?.[key] || dictionary.en?.[key] || fallback || key;
    return interpolate(value, variables);
  };
  const groupKeys = {
    playback: ["commands.groupPlayback", "Playback"],
    library: ["commands.groupLibrary", "Your library"],
    start: ["commands.groupStart", "Start & voice"],
    fun: ["commands.groupFun", "Fun & games"],
    stats: ["commands.groupStats", "Stats & activity"],
    settings: ["commands.groupSettings", "Settings & privacy"],
    premium: ["commands.groupPremium", "Premium"],
    help: ["commands.groupHelp", "Help & community"],
    protection: ["commands.groupProtection", "Protection"],
    community: ["commands.groupCommunity", "Community"],
    support: ["commands.groupSupport", "Support"],
    management: ["commands.groupManagement", "Management"],
    utilities: ["commands.groupUtilities", "Utilities"],
    insights: ["commands.groupInsights", "Insights"],
  };
  const localizedAccess = (access) => {
    if (!access) return "";
    const keys = {
      Free: "commands.freeTag",
      Premium: "commands.premiumTag",
      "Varies by action": "commands.actionAccessTag",
      Admin: "commands.adminTag",
      Moderator: "commands.moderatorTag",
      "Free + Premium": "commands.freePremiumTag",
      "Admin + Premium": "commands.adminPremiumTag",
    };
    return keys[access] ? t(keys[access], access) : access;
  };
  const localizedCommand = (command) => {
    const language = locale();
    const translatedUsage = typeof command.usage === "object" ? command.usage[language] : undefined;
    // Descriptions, and most option notes, are only written in English. The real text says what
    // the command does, so it stays on translated pages, marked as English.
    return {
      ...command,
      usage: translatedUsage ?? command.usage?.en ?? command.usage,
      descriptionAttributes: language === "en" ? "" : ' lang="en" dir="ltr"',
      usageAttributes: language === "en" || translatedUsage ? "" : ' lang="en" dir="ltr"',
      access: localizedAccess(command.access),
    };
  };
  const applyStaticCopy = () => {
    const copy = [
      [".commands-hero h1", "commands.heroTitle"],
      [".commands-hero__lead", "commands.heroLead"],
      [".command-finder__kicker", "commands.chooseBot"],
      [".command-finder__intro h2", "commands.exploreTitle"],
      [".command-finder__intro p:last-child", "commands.exploreSub"],
      [".command-product-picker", "commands.botAria", "aria-label"],
      ["[data-command-product=tts] small", "commands.voiceCommunity"],
      ["[data-command-product=helper] small", "commands.serverOperations"],
      [".command-search .sr-only", "commands.search"],
      ["#commandSearch", "commands.searchPlaceholder", "placeholder"],
      ["#commandFilters", "commands.filters", "aria-label"],
      [".commands-section__head .command-finder__kicker", "commands.fullCatalogue"],
      [".commands-aside__block--accent > .command-finder__kicker", "commands.newHere"],
      [".commands-aside__block:not(.commands-aside__block--accent) > .command-finder__kicker", "commands.readingLabels"],
      [".commands-legend li:nth-child(1) span:last-child", "commands.freeHelp"],
      [".commands-legend li:nth-child(2) span:last-child", "commands.premiumHelp"],
      [".commands-legend li:nth-child(3) span:last-child", "commands.adminHelp"],
    ];
    copy.forEach(([selector, key, attribute]) => {
      const element = document.querySelector(selector);
      if (!element) return;
      const value = t(key, element.textContent || element.getAttribute(attribute) || "");
      if (attribute) element.setAttribute(attribute, value);
      else element.textContent = value;
    });
    document.querySelectorAll(".commands-legend .command-tag").forEach((tag) => {
      // Later language changes translate from the original label, not from an earlier translation.
      tag.dataset.access ||= tag.textContent.trim();
      tag.textContent = localizedAccess(tag.dataset.access);
    });
  };

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const tagClass = (tag) => tag === "Varies by action" ? "" : tag.toLowerCase().includes("premium") ? "command-tag--premium" : /admin|moderator/i.test(tag) ? "command-tag--admin" : "command-tag--free";
  const current = () => catalogue[product];

  const categoryPaths = {
    playback: '<path d="M9 18V5l12-2v13M9 8l12-2"/><ellipse cx="6" cy="18" rx="3" ry="3"/><ellipse cx="18" cy="16" rx="3" ry="3"/>',
    library: '<path d="M4 4h4v16H4Zm7 0h4v16h-4Zm7 1 3-1 3 15-3 1Z"/>',
    invite: '<circle cx="9" cy="7" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3m3-15v6m-3-3h6"/>',
    leave: '<path d="m11 4-6 5H2v6h3l6 5V4Zm5 5 6 6m0-6-6 6"/>',
    skip: '<path d="m5 4 11 8L5 20V4Zm14 0v16"/>',
    queue: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    stop: '<rect x="5" y="5" width="14" height="14" rx="3"/>',
    laugh: '<circle cx="12" cy="12" r="9"/><path d="M7 13c1 6 9 6 10 0H7Zm1-5h.01m8 0h.01"/>',
    sound: '<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4V8Z"/>',
    join: '<path d="m11 4-6 5H2v6h3l6 5V4Zm4 4a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
    all: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
    start: '<path d="M4 10v4m4-8v12m4-15v18m4-15v12m4-8v4"/>',
    fun: '<path d="M7 6h10c3 0 4 3 5 10 0 3-3 4-5 1l-2-2H9l-2 2c-2 3-5 2-5-1 1-7 2-10 5-10Z"/><path d="M6 10v4m-2-2h4m8-1h.01m3 2h.01"/>',
    stats: '<path d="M4 20h16M7 16v-5m5 5V4m5 12V8"/>',
    settings: '<path d="M3 7h18M3 17h18"/><circle cx="8" cy="7" r="3" fill="#111b2f"/><circle cx="16" cy="17" r="3" fill="#111b2f"/>',
    premium: '<path d="m3 8 4-5h10l4 5-9 13L3 8Zm0 0h18M7 3l5 18 5-18"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3m0 3h.01"/>',
    protection: '<path d="m12 2 8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5Z"/><path d="m8 12 3 3 5-6"/>',
    community: '<circle cx="9" cy="7" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3m1-17a3 3 0 0 1 0 6m3 11v-3a7 7 0 0 0-3-6"/>',
    support: '<rect x="3" y="3" width="18" height="14" rx="4"/><path d="m7 17-1 5 7-5m-6-9h10m-10 4h6"/>',
    management: '<path d="M3 7h18M3 17h18"/><circle cx="8" cy="7" r="3" fill="#111b2f"/><circle cx="16" cy="17" r="3" fill="#111b2f"/>',
    utilities: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m7 9 3 3-3 3m6 0h4"/>',
    insights: '<path d="M4 20h16M7 16v-5m5 5V4m5 12V8"/>',
  };
  const categoryIcon = id => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${categoryPaths[id] || categoryPaths.all}</svg>`;
  function renderFilters() {
    const item = current();
    const entries = [["all",t("commands.all","All")],...item.groups.map(([id,title]) => [id,t(groupKeys[id]?.[0] || id,title)])];
    filtersEl.innerHTML = entries.map(([id,title]) => `<button class="${activeFilter===id ? "is-active" : ""}" type="button" data-filter="${id}" aria-pressed="${activeFilter===id}"><span>${escapeHtml(title)}</span></button>`).join("");
    filtersEl.querySelectorAll("[data-filter]").forEach((button) => button.addEventListener("click", () => {
      activeFilter = button.dataset.filter || "all";
      if (simple) search.value = "";
      filtersEl.querySelectorAll("[data-filter]").forEach((item) => {
        const selected = item === button;
        item.classList.toggle("is-active", selected);
        item.setAttribute("aria-pressed", String(selected));
      });
      render();
    }));
  }

  function renderAside() {
    const item = current();
    if (product === "music") {
      asideTitle.textContent = item.label;
      asideSteps.innerHTML = item.steps.map(([command, copy]) => `<li><code>${escapeHtml(command)}</code><span>${escapeHtml(copy)}</span></li>`).join("");
      asideCta.textContent = item.action;
      asideCta.href = item.href;
      asideCta.removeAttribute("target");
      asideCta.removeAttribute("rel");
      asideNote.textContent = item.contract;
      return;
    }
    const isTts = product === "tts";
    asideTitle.textContent = isTts ? t("commands.threeStepsTts", "Three steps to voice") : t("commands.threeStepsHelper", "Three steps to Helper");
    const stepKeys = {
      "/setup": "commands.step.setup",
      "/join": "commands.step.join",
      "/tts": "commands.step.tts",
      "/help": "commands.step.help",
      "/anti-raid": "commands.step.antiRaid",
      "/ticket-panel": "commands.step.ticketPanel",
    };
    asideSteps.innerHTML = item.steps.map(([command, copy]) => `<li><code>${escapeHtml(command)}</code><span>${escapeHtml(t(stepKeys[command] || "", copy))}</span></li>`).join("");
    asideCta.textContent = isTts ? t("commands.addTts", item.action) : t("commands.addHelper", item.action);
    asideCta.href = item.href;
    asideCta.toggleAttribute("target", item.external);
    asideCta.toggleAttribute("rel", item.external);
    if (item.external) asideCta.setAttribute("rel", "noopener noreferrer");
    asideNote.textContent = isTts ? t("commands.contractTts", item.contract) : t("commands.contractHelper", item.contract);
  }

  function syntaxDisclosure(variants, query) {
    if (!variants.length) return "";
    const syntax = t("commands.syntax", "Command syntax");
    const notation = t("commands.syntaxNotation", "<required> · [optional]");
    const matchesVariant = variants.some(variant => matchesSyntax(variant, query));
    return '<details class="command-row__syntax"' + (matchesVariant ? ' open' : '') + '>'
      + '<summary>' + escapeHtml(syntax) + '</summary>'
      + '<span>' + escapeHtml(notation) + '</span>'
      + '<ul>' + variants.map(variant => '<li><samp dir="ltr">' + escapeHtml(variant) + '</samp></li>').join("") + '</ul>'
      + '</details>';
  }

  function commandRow(command, query) {
    const localized = localizedCommand(command);
    const variants = syntaxVariants(command);
    const disclosure = syntaxDisclosure(variants, query);
    const usage = localized.usage && (!nestedSyntax(command).length || typeof command.usage === "object")
      ? '<span class="command-row__usage"' + localized.usageAttributes + '>' + escapeHtml(localized.usage) + '</span>'
      : "";
    const permission = command.permission?.toLowerCase().replaceAll("_", " ").replace("manage guild", "manage server");
    const accessTitle = command.access === "Varies by action" || command.access === "Plus / Premium"
      ? localized.usage
      : command.product === "helper" || command.product === "music"
      ? (permission ? `Free plan. Requires ${permission} or Administrator.` : "Free plan. No command-specific staff permission required.")
      : localized.access;
    const baseTag = localized.access ? `<span class="command-tag ${tagClass(command.access)}" title="${escapeHtml(accessTitle)}" aria-label="${escapeHtml(localized.access + ": " + accessTitle)}">${escapeHtml(localized.access)}</span>` : "";
    const tags = command.premiumExtras
      ? `<span class="command-row__tags">${baseTag}<span class="command-tag command-tag--premium" title="${escapeHtml(command.premiumExtras)}" aria-label="${escapeHtml(command.premiumExtras)}">${escapeHtml(t("commands.premiumExtrasTag", "Premium extras"))}</span></span>`
      : baseTag;
    if (!simple) return `<article class="command-row"><div class="command-row__top"><code>${escapeHtml(localized.name)}</code>${tags}</div><p${localized.descriptionAttributes}>${escapeHtml(localized.description)}</p>${usage}${disclosure}</article>`;
    return `<article class="command-row" data-category="${escapeHtml(command.category)}">
      <div class="command-row__copy"><code>${escapeHtml(localized.name)}</code>
      <p${localized.descriptionAttributes}>${escapeHtml(localized.description)}</p>
      ${usage}${disclosure}</div>
      ${tags}
    </article>`;
  }

  function render() {
    const item = current();
    const query = (search?.value || "").trim().toLowerCase();
    const visible = item.commands.filter((command) => {
      const matchesFilter = activeFilter === "all" || command.category === activeFilter;
      const usage = typeof command.usage === "object" ? Object.values(command.usage).join(" ") : command.usage;
      const variants = syntaxVariants(command);
      const searchable = `${command.name} ${command.description} ${command.access} ${usage} ${command.premiumExtras || ""} ${variants.join(" ")}`.toLowerCase();
      return matchesFilter && (!query || searchable.includes(query) || variants.some(variant => matchesSyntax(variant, query)));
    });
    groupsEl.innerHTML = (simple && query) ? `<div class="command-list">${visible.map(command => commandRow(command, query)).join("")}</div>` : item.groups.map(([id, title, note]) => {
      const items = visible.filter((command) => command.category === id);
      if (!items.length) return "";
      const groupTitle = t(groupKeys[id]?.[0] || id, title);
      const groupNote = t(`commands.group.${id}.note`, note);
      return `<section class="command-group" aria-labelledby="group-${id}">
        <div class="command-group__head"><div><div class="command-group__title">${simple ? categoryIcon(id) : ""}<h3 id="group-${id}">${groupTitle}</h3><span class="command-group__count">${items.length}</span></div><p>${groupNote}</p></div></div>
        <div class="command-list">${items.map(command => commandRow(command, query)).join("")}</div>
      </section>`;
    }).join("");
    result.textContent = query || activeFilter !== "all"
      ? t(visible.length === 1 ? "commands.resultsMatchOne" : "commands.resultsMatchMany", "{n} commands match your search.", { n: visible.length })
      : t("commands.resultsAll", "Showing all {n} {product} commands.", { n: visible.length, product: item.label });
    if (simple && locale()==="en") result.textContent = `${visible.length} ${query ? (visible.length===1 ? "result" : "results") : "commands"}`;
    document.querySelectorAll(".command-empty").forEach((empty) => empty.remove());
    if (!visible.length) result.insertAdjacentHTML("afterend", `<p class="command-empty">${escapeHtml(simple && locale()==="en" ? "No commands found. Try another word." : t("commands.noMatch", "No commands match that search. Try a shorter word or choose a different category."))}</p>`);
  }

  function setProduct(nextProduct) {
    product = nextProduct;
    activeFilter = "all";
    search.value = "";
    const item = current();
    search.placeholder = simple && locale()==="en" ? "Search commands…" : t("commands.searchPlaceholder", item.search);
    document.getElementById("catalogueTitle").textContent = item.label;
    document.getElementById("catalogueNote").textContent = t("commands.catalogueNote", item.note);
    productButtons.forEach((button) => {
      const selected = button.dataset.commandProduct === product;
      button.classList.toggle("is-active", selected);
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    renderFilters();
    renderAside();
    render();
  }

  productButtons.forEach((button) => {
    button.addEventListener("click", () => setProduct(button.dataset.commandProduct));
    button.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const index = productButtons.indexOf(button);
      const next = event.key === "Home" ? productButtons[0] : event.key === "End" ? productButtons.at(-1) : productButtons[(index + (event.key === "ArrowRight" ? 1 : -1) + productButtons.length) % productButtons.length];
      setProduct(next.dataset.commandProduct);
      next.focus();
    });
  });
  search?.addEventListener("input", () => {
    if (simple && search.value.trim() && activeFilter!=="all") {
      activeFilter="all";
      renderFilters();
    }
    render();
  });
  window.addEventListener("vozen:languagechange", () => { applyStaticCopy(); setProduct(product); });
  document.addEventListener("keydown", (event) => {
    if (event.key === "/" && document.activeElement !== search && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      search?.focus();
    }
  });

  applyStaticCopy();
  setProduct(product);
})();
