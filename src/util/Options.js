'use strict';

const ClientProperties = require('./ClientProperties');
const { UserAgent } = require('./Constants');
const Intents = require('./Intents');

/**
 * Rate limit data
 * @typedef {Object} RateLimitData
 * @property {number} timeout Time until this rate limit ends, in milliseconds
 * @property {number} limit The maximum amount of requests of this endpoint
 * @property {string} method The HTTP method of this request
 * @property {string} path The path of the request relative to the HTTP endpoint
 * @property {string} route The route of the request relative to the HTTP endpoint
 * @property {boolean} global Whether this is a global rate limit
 */

/**
 * Whether this rate limit should throw an Error
 * @typedef {Function} RateLimitQueueFilter
 * @param {RateLimitData} rateLimitData The data of this rate limit
 * @returns {boolean|Promise<boolean>}
 */

/**
 * Backup pacing, applied in both `Sequential` and `Burst` (categories are created one at a time).
 * @typedef {Object} ClientBackupOptions
 * @property {number} [interval=2000] Milliseconds to wait between each batch of channel creations
 * @property {number} [channels=2] Number of channels created per batch (categories are excluded)
 * @property {number} [createChannels=8] Batch size when `maxMessagesPerChannel <= 0` (structure-only create)
 * @property {number} [createInterval=0] Pause between batches for structure-only create
 * @property {number} [clearChannels] Channel deletes per batch in clearGuild (no pause between batches)
 */

/**
 * Returns the cache used by a manager.
 * @typedef {Function} CacheFactory
 * @param {Function} manager The manager class the cache is being requested from.
 * @param {Function} holds The class that the cache will hold.
 * @returns {Collection} A Collection used to store the cache of the manager.
 */

/**
 * Solves a captcha and returns its token.
 * @typedef {Function} CaptchaSolver
 * @param {Captcha} captcha Discord Captcha
 * @param {string} UserAgent Current UserAgent
 * @returns {Promise<string>} HCaptcha Token
 * @example
 * const Captcha = require("2captcha")
 * // A new 'solver' instance with our API key
 * const solver = new Captcha.Solver("<Your 2captcha api key>")
 * function solveCaptcha(captcha, UA) {
 *  return solver.hcaptcha(captcha.captcha_sitekey, 'discord.com', {
 *    invisible: 1,
 *    userAgent: UA,
 *    data: captcha.captcha_rqdata,
 *  }).then(res => res.data)
 * }
 */

/**
 * Options for a client.
 * @typedef {Object} ClientOptions
 * @property {number} [DMChannelVoiceStatusSync=0] The amount of time in milliseconds that the Client to register the event with each DM channel (0=Disable)
 * @property {number} [captchaRetryLimit=3] Captcha retry limit
 * @property {CaptchaSolver} [captchaSolver] Captcha Solver
 * @property {string} [TOTPKey] TOTP key / 2FA Key for two-factor authentication
 * @property {Snowflake|null} [questVoiceChannelId=null] Voice channel id used for stream/activity quests
 * This is a 32-character Base32 string (excluding spaces), typically shown only once during your 2FA setup (QR code), or in the "Manual Entry" section.
 * The library automatically removes spaces and converts the secret to uppercase.
 * Example value: 'ftc3 uz6q 5lpw 2kew 4thr vtyp n2cu topn' or 'WSLIVE6EKYSRMVRBZLFGG2KVIVJMMQY5'
 * @property {number} [closeTimeout=5000] The amount of time in milliseconds to wait for the close frame to be received
 * from the WebSocket.
 * <info>Don't have this too high/low. It's best to have it between 2000-6000 ms.</info>
 * (e.g. recommended shard count, shard count of the ShardingManager)
 * @property {CacheFactory} [makeCache] Function to create a cache.
 * You can use your own function, or the {@link Options} class to customize the Collection used for the cache.
 * <warn>Overriding the cache used in `GuildManager`, `ChannelManager`, `GuildChannelManager`, `RoleManager`,
 * and `PermissionOverwriteManager` is unsupported and **will** break functionality</warn>
 * @property {number} [messageCacheLifetime=0] DEPRECATED: Pass `lifetime` to `sweepers.messages` instead.
 * How long a message should stay in the cache until it is considered sweepable (in seconds, 0 for forever)
 * @property {number} [messageSweepInterval=0] DEPRECATED: Pass `interval` to `sweepers.messages` instead.
 * How frequently to remove messages from the cache that are older than the message cache lifetime
 * (in seconds, 0 for never)
 * @property {MessageMentionOptions} [allowedMentions] Default value for {@link MessageOptions#allowedMentions}
 * @property {number} [invalidRequestWarningInterval=0] The number of invalid REST requests (those that return
 * 401, 403, or 429) in a 10 minute window between emitted warnings (0 for no warnings). That is, if set to 500,
 * warnings will be emitted at invalid request number 500, 1000, 1500, and so on.
 * @property {PartialType[]} [partials=['USER', 'CHANNEL', 'GUILD_MEMBER', 'MESSAGE', 'REACTION', 'GUILD_SCHEDULED_EVENT']] Structures allowed to be partial. This means events can be emitted even when
 * they're missing all the data for a particular structure. See the "Partial Structures" topic on the
 * [guide](https://discordjs.guide/popular-topics/partials.html) for some
 * important usage information, as partials require you to put checks in place when handling data.
 * @property {number} [restWsBridgeTimeout=5000] Maximum time permitted between REST responses and their
 * corresponding WebSocket events
 * @property {number} [restTimeOffset=500] Extra time in milliseconds to wait before continuing to make REST
 * requests (higher values will reduce rate-limiting errors on bad connections)
 * @property {number} [restRequestTimeout=15000] Time to wait before cancelling a REST request, in milliseconds
 * @property {number} [restSweepInterval=60] How frequently to delete inactive request buckets, in seconds
 * (or 0 for never)
 * @property {number} [restGlobalRateLimit=0] How many requests to allow sending per second (0 for unlimited, 50 for
 * the standard global limit used by Discord)
 * @property {string[]|RateLimitQueueFilter} [rejectOnRateLimit] Decides how rate limits and pre-emptive throttles
 * should be handled. If this option is an array containing the prefix of the request route (e.g. /channels to match any
 * route starting with /channels, such as /channels/222197033908436994/messages) or a function returning true, a
 * {@link RateLimitError} will be thrown. Otherwise the request will be queued for later
 * @property {number} [retryLimit=1] How many times to retry on 5XX errors
 * (Infinity for an indefinite amount of retries)
 * @property {boolean} [failIfNotExists=true] Default value for {@link ReplyMessageOptions#failIfNotExists}
 * @property {PresenceData} [presence={ status: 'online', since: 0, activities: [], afk: false }] Presence data to use upon login
 * @property {ClientBackupOptions} [backups] Pacing for backup create/load (any `apiRequestMethod`)
 * @property {string} [apiRequestMethod='Sequential'] How REST requests are dispatched:
 * * `Sequential` - one request at a time per route, waits for rate limits (`retry_after`)
 * * `Burst` - never waits for rate limits: requests go out even when the route is limited, and a 429 rejects
 * with a {@link RateLimitError} instead of sleeping. Backup pacing (`backups.interval`) is still respected.
 * <warn>`Burst` counts every 429 towards Discord's invalid request limit (10 000 per 10 minutes per IP)</warn>
 * @property {boolean} [warnDuplicateActivities=false] Emit a warning when multiple activities in one presence update share the same `application_id`
 * @property {number} [externalAssetCacheLifetime=21600000] Lifetime in milliseconds for {@link RichPresence.getExternal} result cache (default 6 hours)
 * @property {number} [waitGuildTimeout=15_000] Time in milliseconds that Clients with the GUILDS intent should wait for
 * missing guilds to be received before starting the bot. If not specified, the default is 15 seconds.
 * @property {SweeperOptions} [sweepers={}] Options for cache sweeping
 * @property {DeviceName} [device='desktop'] Browser or application to appear as, for both the REST requests and the
 * WebSocket. Same as the second parameter of {@link Client#login}
 * @property {boolean} [secure=false] Fetch the latest build properties (build number, version...) on `login()`, and save
 * them in a local file. If it fails, the last known ones are used
 * @property {boolean} [restart=false] Check for a new Discord build every 5 minutes and reconnect with it as soon as
 * one is available, keeping the cache. Also fetches the latest build on `login()`.
 * <warn>Active voice connections and streams may be interrupted</warn>
 * @property {WebsocketOptions} [ws] Options for the WebSocket
 * @property {HTTPOptions} [http] HTTP options
 */

/**
 * Options for {@link Sweepers} defining the behavior of cache sweeping
 * @typedef {Object<SweeperKey, SweepOptions>} SweeperOptions
 */

/**
 * Options for sweeping a single type of item from cache
 * @typedef {Object} SweepOptions
 * @property {number} interval The interval (in seconds) at which to perform sweeping of the item
 * @property {number} [lifetime] How long an item should stay in cache until it is considered sweepable.
 * <warn>This property is only valid for the `invites`, `messages`, and `threads` keys. The `filter` property
 * is mutually exclusive to this property and takes priority</warn>
 * @property {GlobalSweepFilter} filter The function used to determine the function passed to the sweep method
 * <info>This property is optional when the key is `invites`, `messages`, or `threads` and `lifetime` is set</info>
 */

/**
 * WebSocket options (these are left as snake_case to match the API)
 * @typedef {Object} WebsocketOptions
 * @property {AgentOptions} [agent={}] HTTPS Agent options (WS Proxy)
 * @property {boolean} [compress=false] Whether to compress data sent on the connection
 * @property {WebSocketProperties} [properties] Properties to identify the client with
 */

/**
 * Properties identifying the client. They are filled in by the `device` option.
 * @typedef {Object} WebSocketProperties
 * @property {string} [os] Operating system
 * @property {string} [browser] Browser or application
 * @property {string} [device] Device
 */

/**
 * HTTPS Agent options.
 * @typedef {Object} AgentOptions
 * @see {@link https://nodejs.org/api/https.html#https_class_https_agent}
 * @see {@link https://nodejs.org/api/http.html#http_new_agent_options}
 */

/**
 * ProxyAgent options.
 * @typedef {Object} ProxyAgentOptions
 * @see {@link https://github.com/nodejs/undici/blob/main/docs/docs/api/ProxyAgent.md}
 */

/**
 * HTTP options
 * @typedef {Object} HTTPOptions
 * @property {number} [version=9] API version to use
 * @property {ProxyAgentOptions} [agent={}] ProxyAgent options
 * @property {string} [api='https://discord.com/api'] Base URL of the API
 * @property {string} [cdn='https://cdn.discordapp.com'] Base URL of the CDN
 * @property {string} [invite='https://discord.gg'] Base URL of invites
 * @property {string} [template='https://discord.new'] Base URL of templates
 * @property {Object} [headers] Additional headers to send for all API requests
 * @property {string} [scheduledEvent='https://discord.com/events'] Base URL of guild scheduled events
 */

/**
 * Contains various utilities for client options.
 */
class Options extends null {
  /**
   * Fetches the latest Discord desktop properties and saves them in the local file.
   * Does not run on login unless {@link ClientOptions#secure} is set.
   * @param {string} [releaseChannel='stable'] `stable`, `ptb`, `canary`, etc.
   * @returns {Promise<?Object>}
   * @example
   * const props = await Options.fetchClientProperties('stable');
   * const client = new Client({ ws: { properties: { release_channel: 'stable', ...props } } });
   */
  static fetchClientProperties(releaseChannel = 'stable') {
    return ClientProperties.awaitLatest(releaseChannel);
  }

  /**
   * The default client options.
   * @returns {ClientOptions}
   */
  static createDefault() {
    return {
      device: 'desktop',
      secure: false,
      restart: false,
      DMChannelVoiceStatusSync: 0,
      captchaRetryLimit: 3,
      captchaSolver: () => {
        const err = new Error('CAPTCHA_SOLVER_NOT_IMPLEMENTED');
        err.cause =
          'You need to provide a captcha solver to use this feature\nExample: const client = new Client({ captchaSolver: yourAsyncFunction })';
        throw err;
      },
      TOTPKey: null,
      questVoiceChannelId: null,
      closeTimeout: 5_000,
      waitGuildTimeout: 15_000,
      shardCount: 1,
      shards: [0],
      makeCache: this.cacheWithLimits(this.defaultMakeCacheSettings),
      messageCacheLifetime: 0,
      messageSweepInterval: 0,
      invalidRequestWarningInterval: 0,
      intents: Intents.ALL,
      partials: ['USER', 'CHANNEL', 'GUILD_MEMBER', 'MESSAGE', 'REACTION', 'GUILD_SCHEDULED_EVENT'], // Enable the partials
      restWsBridgeTimeout: 5_000,
      restRequestTimeout: 15_000,
      restGlobalRateLimit: 0,
      retryLimit: 1,
      restTimeOffset: 500,
      restSweepInterval: 60,
      failIfNotExists: true,
      backups: {
        interval: 2_000,
        channels: 2,
      },
      apiRequestMethod: 'Sequential',
      warnDuplicateActivities: false,
      externalAssetCacheLifetime: 6 * 60 * 60 * 1000,
      presence: { status: 'online', since: 0, activities: [], afk: true },
      sweepers: {},
      ws: {
        capabilities: 0, // https://discord-userdoccers.vercel.app/topics/gateway#gateway-capabilities
        properties: ClientProperties.createRuntimeProperties({
          os: 'Windows',
          browser: 'Discord Client',
          release_channel: 'stable',
          client_version: ClientProperties.FALLBACK_WS_PROPERTIES.client_version,
          os_version: ClientProperties.FALLBACK_WS_PROPERTIES.os_version,
          os_arch: 'x64',
          app_arch: 'x64',
          system_locale: 'en-US',
          has_client_mods: false,
          browser_user_agent: UserAgent,
          browser_version: ClientProperties.FALLBACK_WS_PROPERTIES.browser_version,
          os_sdk_version: '19045',
          client_build_number: ClientProperties.FALLBACK_WS_PROPERTIES.client_build_number,
          native_build_number: ClientProperties.FALLBACK_WS_PROPERTIES.native_build_number,
          client_event_source: null,
          client_app_state: 'focused',
        }),
        compress: false,
        client_state: {
          guild_versions: {},
        },
        version: 9,
        agent: {},
      },
      proxy: null,
      http: {
        agent: {},
        headers: {
          'User-Agent': UserAgent,
        },
        version: 9,
        api: 'https://discord.com/api',
        cdn: 'https://cdn.discordapp.com',
        invite: 'https://discord.gg',
        template: 'https://discord.new',
        scheduledEvent: 'https://discord.com/events',
      },
    };
  }

  /**
   * Create a cache factory using predefined settings to sweep or limit.
   * @param {Object<string, LimitedCollectionOptions|number>} [settings={}] Settings passed to the relevant constructor.
   * If no setting is provided for a manager, it uses Collection.
   * If a number is provided for a manager, it uses that number as the max size for a LimitedCollection.
   * If LimitedCollectionOptions are provided for a manager, it uses those settings to form a LimitedCollection.
   * @returns {CacheFactory}
   * @example
   * // Store up to 200 messages per channel and discard archived threads if they were archived more than 4 hours ago.
   * // Note archived threads will remain in the guild and client caches with these settings
   * Options.cacheWithLimits({
   *    MessageManager: 200,
   *    ThreadManager: {
   *      sweepInterval: 3600,
   *      sweepFilter: LimitedCollection.filterByLifetime({
   *        getComparisonTimestamp: e => e.archiveTimestamp,
   *        excludeFromSweep: e => !e.archived,
   *      }),
   *    },
   *  });
   * @example
   * // Sweep messages every 5 minutes, removing messages that have not been edited or created in the last 30 minutes
   * Options.cacheWithLimits({
   *   // Keep default thread sweeping behavior
   *   ...Options.defaultMakeCacheSettings,
   *   // Override MessageManager
   *   MessageManager: {
   *     sweepInterval: 300,
   *     sweepFilter: LimitedCollection.filterByLifetime({
   *       lifetime: 1800,
   *       getComparisonTimestamp: e => e.editedTimestamp ?? e.createdTimestamp,
   *     })
   *   }
   * });
   */
  static cacheWithLimits(settings = {}) {
    const { Collection } = require('@discordjs/collection');
    const LimitedCollection = require('./LimitedCollection');

    return manager => {
      const setting = settings[manager.name];
      /* eslint-disable-next-line eqeqeq */
      if (setting == null) {
        return new Collection();
      }
      if (typeof setting === 'number') {
        if (setting === Infinity) {
          return new Collection();
        }
        return new LimitedCollection({ maxSize: setting });
      }
      /* eslint-disable eqeqeq */
      const noSweeping =
        setting.sweepFilter == null ||
        setting.sweepInterval == null ||
        setting.sweepInterval <= 0 ||
        setting.sweepInterval === Infinity;
      const noLimit = setting.maxSize == null || setting.maxSize === Infinity;
      /* eslint-enable eqeqeq */
      if (noSweeping && noLimit) {
        return new Collection();
      }
      return new LimitedCollection(setting);
    };
  }

  /**
   * Create a cache factory that always caches everything.
   * @returns {CacheFactory}
   */
  static cacheEverything() {
    const { Collection } = require('@discordjs/collection');
    return () => new Collection();
  }

  /**
   * The default settings passed to {@link ClientOptions.makeCache}.
   * The caches that this changes are:
   * * `MessageManager` - Limit to 200 messages
   * * `ChannelManager` - Sweep archived threads
   * * `GuildChannelManager` - Sweep archived threads
   * * `ThreadManager` - Sweep archived threads
   * <info>If you want to keep default behavior and add on top of it you can use this object and add on to it, e.g.
   * `makeCache: Options.cacheWithLimits({ ...Options.defaultMakeCacheSettings, ReactionManager: 0 })`</info>
   * @type {Object<string, LimitedCollectionOptions|number>}
   */
  static get defaultMakeCacheSettings() {
    return {
      MessageManager: 200,
      ChannelManager: {
        sweepInterval: 3600,
        sweepFilter: require('./Util').archivedThreadSweepFilter(),
      },
      GuildChannelManager: {
        sweepInterval: 3600,
        sweepFilter: require('./Util').archivedThreadSweepFilter(),
      },
      ThreadManager: {
        sweepInterval: 3600,
        sweepFilter: require('./Util').archivedThreadSweepFilter(),
      },
    };
  }
}

/**
 * The default settings passed to {@link ClientOptions.sweepers}.
 * The sweepers that this changes are:
 * * `threads` - Sweep archived threads every hour, removing those archived more than 4 hours ago
 * <info>If you want to keep default behavior and add on top of it you can use this object and add on to it, e.g.
 * `sweepers: { ...Options.defaultSweeperSettings, messages: { interval: 300, lifetime: 600 } }`</info>
 * @type {SweeperOptions}
 */
Options.defaultSweeperSettings = {
  threads: {
    interval: 3600,
    lifetime: 14400,
  },
};

module.exports = Options;
