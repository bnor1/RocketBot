


const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags,
  PermissionFlagsBits
} = require("discord.js");

const fs = require("fs");
const path = require("path");

// ===============================
// IMAGES
// ===============================

const ASSETS = {
  main: path.join(__dirname, "assets", "main.jpg"),
  keypad: path.join(__dirname, "assets", "keypad.jpg"),
  warning: path.join(__dirname, "assets", "warning.jpg"),
  terminal: path.join(__dirname, "assets", "terminal.jpg"),
  rocket: path.join(__dirname, "assets", "rocket.jpg")
};

function imageFile(name) {
  if (!ASSETS[name] || !fs.existsSync(ASSETS[name])) {
    throw new Error(`Image not found: ${name}`);
  }

  return {
    attachment: ASSETS[name],
    name: `${name}.jpg`
  };
}

async function updateView(interaction, embed, components, imageName = null) {
  return interaction.update({
    embeds: [embed],
    components,
    attachments: [],
    files: imageName ? [imageFile(imageName)] : []
  });
}

async function replyView(interaction, embed, components, imageName = null) {
  return interaction.reply({
    embeds: [embed],
    components,
    flags: MessageFlags.Ephemeral,
    files: imageName ? [imageFile(imageName)] : []
  });
}

// ===============================
// SETTINGS
// ===============================

const TOKEN = process.env.DISCORD_TOKEN;
const CHANNEL_ID = "1578046863469322564";
const NOOSE_ROLE_ID = process.env.NOOSE_ROLE_ID || "";
const ACCESS_CODE = process.env.ACCESS_CODE || "8.8.8.8";

const GLOBAL_ALERT_COOLDOWN_MS = 5 * 60 * 1000;
const COLLECT_COOLDOWN_MS = 5 * 60 * 1000;
const DM_ALERT_COOLDOWN_MS = 10 * 60 * 1000;
const DM_DELAY_MS = 1000;
const MAX_DM_RECIPIENTS = 500;

const DATA_FILE = path.join(__dirname, "data.json");

// تأكيدات التحذير المعلقة
const pendingDmAlerts = new Map();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages
  ]
});

// ===============================
// DATABASE
// ===============================

function defaultData() {
  return {
    panelMessageId: null,
    profiles: {},
    powerState: {
      "لوس سانتوس": true,
      "ساندي شور": true,
      "بوليتو باي": true
    },
    project: {
      inventory: {},
      contributors: {},
      launched: false,
      operationNumber: 1000
    },
    lastGlobalAlert: {},
    dmSubscribers: {},
    lastDmAlert: {}
  };
}

function loadData() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const saved = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
      const defaults = defaultData();

      return {
        ...defaults,
        ...saved,
        powerState: {
          ...defaults.powerState,
          ...(saved.powerState || {})
        },
        project: {
          ...defaults.project,
          ...(saved.project || {})
        },
        profiles: saved.profiles || {},
        lastGlobalAlert: saved.lastGlobalAlert || {},
        dmSubscribers: saved.dmSubscribers || {},
        lastDmAlert: saved.lastDmAlert || {}
      };
    }
  } catch (error) {
    console.error("Database load error:", error);
  }

  return defaultData();
}

const data = loadData();

function saveData() {
  try {
    fs.writeFileSync(
      DATA_FILE,
      JSON.stringify(data, null, 2),
      "utf8"
    );
  } catch (error) {
    console.error("Database save error:", error);
  }
}

function getProfile(userId) {
  if (!data.profiles[userId]) {
    data.profiles[userId] = {
      selectedCity: "لوس سانتوس",
      radioChannel: "الموجة العامة",
      radioFreq: "148.25 MHz",
      lastRadioMessage: "لا توجد رسائل مبثوثة بعد.",
      lastCollect: 0,
      inventory: {},
      pendingAction: null
    };

    saveData();
  }

  return data.profiles[userId];
}

// ===============================
// PROJECT RESOURCES
// ===============================

const RESOURCES = {
  metal: {
    name: "سبائك معدنية",
    emoji: "🔩",
    required: 10
  },
  electronic: {
    name: "إلكترونيات",
    emoji: "💻",
    required: 10
  },
  fuel: {
    name: "وقود محاكاة",
    emoji: "🛢️",
    required: 10
  },
  control: {
    name: "وحدات تحكم خيالية",
    emoji: "🎛️",
    required: 10
  },
  rare: {
    name: "قطع نادرة",
    emoji: "💎",
    required: 10
  }
};

const RESOURCE_KEYS = Object.keys(RESOURCES);

function getProjectProgress() {
  let total = 0;
  let completed = 0;

  for (const key of RESOURCE_KEYS) {
    const required = RESOURCES[key].required;
    const amount = data.project.inventory[key] || 0;

    total += required;
    completed += Math.min(amount, required);
  }

  return Math.floor((completed / total) * 100);
}

function progressBar(percent) {
  const filled = Math.floor(percent / 10);
  return "█".repeat(filled) + "░".repeat(10 - filled);
}

function resourceList(inventory) {
  return RESOURCE_KEYS.map(key => {
    const item = RESOURCES[key];

    return `${item.emoji} **${item.name}:** ${inventory[key] || 0}`;
  }).join("\n");
}

// ===============================
// PERMISSIONS
// ===============================

function canOperate(interaction) {
  if (!interaction.inGuild() || !interaction.member) {
    return false;
  }

  const isOwner =
    interaction.guild?.ownerId === interaction.user.id;

  const hasManagerPermission =
    interaction.memberPermissions?.has(
      PermissionFlagsBits.ManageGuild
    ) ||
    interaction.memberPermissions?.has(
      PermissionFlagsBits.Administrator
    );

  const roles = interaction.member.roles;

  const hasNooseRole =
    Boolean(NOOSE_ROLE_ID) &&
    (
      roles?.cache?.has(NOOSE_ROLE_ID) ||
      (Array.isArray(roles) && roles.includes(NOOSE_ROLE_ID))
    );

  return Boolean(
    isOwner || hasManagerPermission || hasNooseRole
  );
}

// ===============================
// EMBEDS
// ===============================

function footer(embed) {
  return embed.setFooter({
    text: "UNKNOWN PATH • ETTE"
  });
}

function panelEmbed() {
  return footer(
    new EmbedBuilder()
      .setColor("#990000")
      .setTitle("UNKNOWN PATH // MAIN ACCESS")
      .setDescription(
        "مرحباً بك في منظومة الطريق المجهول.\n\n" +
        "تم تجهيز النظام المركزي.\n" +
        "جميع الأنظمة تعمل داخل محاكاة السيرفر.\n\n" +
        "اضغط على زر الدخول للوصول إلى الواجهة الخاصة بك."
      )
      .setImage("attachment://main.jpg")
      .addFields(
        {
          name: "حالة المنظومة",
          value: "🟢 متصلة",
          inline: true
        },
        {
          name: "نظام الحماية",
          value: "🔒 مفعل",
          inline: true
        }
      )
      .setTimestamp()
  );
}

function lockedEmbed() {
  return footer(
    new EmbedBuilder()
      .setColor("#30363d")
      .setTitle("UNKNOWN PATH // SECURE ACCESS")
      .setDescription(
        "تم قفل واجهة التحكم.\n" +
        "أدخل رمز الوصول للمتابعة."
      )
      .setImage("attachment://keypad.jpg")
  );
}

function warningEmbed() {
  return footer(
    new EmbedBuilder()
      .setColor("#cc0000")
      .setTitle("ACCESS DENIED")
      .setDescription(
        "تم رفض الوصول إلى المنظومة.\n\n" +
        "رمز الدخول غير صحيح.\n" +
        "يرجى المحاولة مرة أخرى."
      )
      .setImage("attachment://warning.jpg")
  );
}

function mainMenuEmbed() {
  return footer(
    new EmbedBuilder()
      .setColor("#990000")
      .setTitle("UNKNOWN PATH")
      .setDescription(
        "تم التحقق من الهوية بنجاح.\n" +
        "تم فتح منظومة ETTE.\n\n" +
        "اختر القسم المطلوب من القائمة."
      )
      .setImage("attachment://terminal.jpg")
  );
}

function powerEmbed(profile) {
  const states = Object.entries(data.powerState)
    .map(([city, enabled]) =>
      `${enabled ? "🟢" : "🔴"} ${city}: ${enabled ? "متصلة" : "منقطعة"}`
    )
    .join("\n");

  return footer(
    new EmbedBuilder()
      .setColor("#990000")
      .setTitle("إدارة شبكة الكهرباء")
      .setDescription(
        `المدينة المحددة: **${profile.selectedCity}**\n\n` +
        `**حالة الشبكة:**\n${states}`
      )
  );
}

function radioEmbed(profile) {
  return footer(
    new EmbedBuilder()
      .setColor("#168b38")
      .setTitle("راديو الطوارئ")
      .setDescription(
        `**الموجة:** ${profile.radioChannel}\n` +
        `**التردد:** ${profile.radioFreq}\n` +
        `**حالة الجهاز:** متصل\n\n` +
        `**آخر بث:**\n${profile.lastRadioMessage}`
      )
  );
}

function rocketEmbed() {
  const percent = getProjectProgress();

  const status = data.project.launched
    ? "🚀 تمت المحاكاة"
    : percent >= 100
      ? "🟢 المشروع مكتمل"
      : "🟡 المشروع قيد التطوير";

  return footer(
    new EmbedBuilder()
      .setColor("#990000")
      .setTitle("UNKNOWN PATH // ROCKET PROJECT")
      .setDescription(
        "**مشروع خيالي داخل السيرفر فقط**\n\n" +
        `**حالة المشروع:** ${status}\n` +
        `**نسبة الإنجاز:** ${percent}%\n` +
        `${progressBar(percent)}\n\n` +
        "**الموارد المطلوبة:**\n" +
        resourceList(data.project.inventory) +
        "\n\n" +
        `**عدد المساهمين:** ${Object.keys(data.project.contributors).length}`
      )
      .setImage("attachment://rocket.jpg")
      .setTimestamp()
  );
}

function personalInventoryEmbed(profile) {
  return footer(
    new EmbedBuilder()
      .setColor("#990000")
      .setTitle("🎒 المخزون الشخصي")
      .setDescription(
        "**الموارد التي جمعتها:**\n\n" +
        resourceList(profile.inventory)
      )
  );
}

function nooseEmbed() {
  return footer(
    new EmbedBuilder()
      .setColor("#990000")
      .setTitle("NOOSE SOS")
      .setDescription(
        "مركز الإنذار العام.\n\n" +
        "يمكن للمصرح لهم إرسال تنبيه عام أو تحذير خاص للمشتركين.\n\n" +
        `**عدد المشتركين في تنبيهات الخاص:** ${Object.keys(data.dmSubscribers).length}`
      )
  );
}

// ===============================
// COMPONENTS
// ===============================

function panelComponents() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("open_access_modal")
        .setLabel("دخول المنظومة")
        .setEmoji("🔐")
        .setStyle(ButtonStyle.Danger)
    )
  ];
}

function accessComponents() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("open_access_modal")
        .setLabel("إدخال رمز الوصول")
        .setEmoji("🔑")
        .setStyle(ButtonStyle.Danger)
    )
  ];
}

function mainMenuComponents() {
  const menu = new StringSelectMenuBuilder()
    .setCustomId("main_menu")
    .setPlaceholder("اختر نظام التحكم")
    .addOptions(
      {
        label: "إدارة شبكة الكهرباء",
        value: "power",
        description: "حالة كهرباء المدن"
      },
      {
        label: "راديو الطوارئ",
        value: "radio",
        description: "الموجات والبلاغات"
      },
      {
        label: "مشروع الصاروخ",
        value: "rocket",
        description: "جمع الموارد وتطوير المشروع"
      },
      {
        label: "NOOSE SOS",
        value: "noose",
        description: "مركز الإنذار والمحاكاة"
      }
    );

  return [new ActionRowBuilder().addComponents(menu)];
}

function powerComponents(profile) {
  const select = new StringSelectMenuBuilder()
    .setCustomId("power_city_select")
    .setPlaceholder("اختر المدينة")
    .addOptions(
      ...Object.keys(data.powerState).map(city => ({
        label: city,
        value: city,
        default: profile.selectedCity === city
      }))
    );

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("power_off_btn")
      .setLabel("قطع الكهرباء")
      .setStyle(ButtonStyle.Danger),

    new ButtonBuilder()
      .setCustomId("power_on_btn")
      .setLabel("إعادة الكهرباء")
      .setStyle(ButtonStyle.Success),

    new ButtonBuilder()
      .setCustomId("back_to_menu")
      .setLabel("الرئيسية")
      .setStyle(ButtonStyle.Secondary)
  );

  return [
    new ActionRowBuilder().addComponents(select),
    buttons
  ];
}

function radioComponents(profile) {
  const select = new StringSelectMenuBuilder()
    .setCustomId("radio_channel_select")
    .setPlaceholder("اختر موجة الراديو")
    .addOptions(
      {
        label: "الموجة العسكرية",
        value: "الموجة العسكرية",
        default: profile.radioChannel === "الموجة العسكرية"
      },
      {
        label: "الموجة العامة",
        value: "الموجة العامة",
        default: profile.radioChannel === "الموجة العامة"
      },
      {
        label: "موجة الطوارئ المشفرة",
        value: "موجة الطوارئ المشفرة",
        default: profile.radioChannel === "موجة الطوارئ المشفرة"
      }
    );

  return [
    new ActionRowBuilder().addComponents(select),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("radio_transmit_btn")
        .setLabel("إرسال بلاغ")
        .setStyle(ButtonStyle.Danger),

      new ButtonBuilder()
        .setCustomId("back_to_menu")
        .setLabel("الرئيسية")
        .setStyle(ButtonStyle.Secondary)
    )
  ];
}

function rocketComponents() {
  const ready =
    getProjectProgress() >= 100 && !data.project.launched;

  const resourceSelect = new StringSelectMenuBuilder()
    .setCustomId("rocket_deposit_select")
    .setPlaceholder("اختر مورداً لإيداعه")
    .addOptions(
      ...RESOURCE_KEYS.map(key => ({
        label: RESOURCES[key].name,
        value: key,
        emoji: RESOURCES[key].emoji
      }))
    );

  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("rocket_collect")
        .setLabel("جمع موارد")
        .setEmoji("📦")
        .setStyle(ButtonStyle.Success),

      new ButtonBuilder()
        .setCustomId("rocket_inventory")
        .setLabel("مخزوني")
        .setEmoji("🎒")
        .setStyle(ButtonStyle.Secondary)
    ),

    new ActionRowBuilder().addComponents(resourceSelect),

    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("rocket_launch")
        .setLabel("إطلاق محاكاة")
        .setEmoji("🚀")
        .setStyle(ButtonStyle.Danger)
        .setDisabled(!ready),

      new ButtonBuilder()
        .setCustomId("back_to_menu")
        .setLabel("الرئيسية")
        .setStyle(ButtonStyle.Secondary)
    )
  ];
}

function rocketConfirmComponents() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("rocket_launch_confirm")
        .setLabel("تأكيد الإطلاق الخيالي")
        .setStyle(ButtonStyle.Danger),

      new ButtonBuilder()
        .setCustomId("rocket_launch_cancel")
        .setLabel("إلغاء")
        .setStyle(ButtonStyle.Secondary)
    )
  ];
}

function nooseComponents(userId) {
  const subscribed = Boolean(data.dmSubscribers[userId]);

  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("noose_alert_btn")
        .setLabel("إرسال تنبيه عام")
        .setStyle(ButtonStyle.Danger),

      new ButtonBuilder()
        .setCustomId("noose_dm_btn")
        .setLabel("تحذير خاص للمشتركين")
        .setStyle(ButtonStyle.Primary)
    ),

    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("noose_subscribe")
        .setLabel(
          subscribed
            ? "إلغاء اشتراك التنبيهات"
            : "استلام تنبيهات الخاص"
        )
        .setStyle(
          subscribed
            ? ButtonStyle.Secondary
            : ButtonStyle.Success
        ),

      new ButtonBuilder()
        .setCustomId("back_to_menu")
        .setLabel("الرئيسية")
        .setStyle(ButtonStyle.Secondary)
    )
  ];
}

function nooseConfirmDmComponents() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("noose_dm_confirm")
        .setLabel("تأكيد الإرسال")
        .setStyle(ButtonStyle.Danger),

      new ButtonBuilder()
        .setCustomId("noose_dm_cancel")
        .setLabel("إلغاء")
        .setStyle(ButtonStyle.Secondary)
    )
  ];
}

// ===============================
// MODALS
// ===============================

function accessModal() {
  const modal = new ModalBuilder()
    .setCustomId("access_code_modal")
    .setTitle("UNKNOWN PATH // ACCESS");

  const input = new TextInputBuilder()
    .setCustomId("access_code_input")
    .setLabel("أدخل رمز الوصول")
    .setPlaceholder("8.8.8.8")
    .setStyle(TextInputStyle.Short)
    .setMinLength(7)
    .setMaxLength(7)
    .setRequired(true);

  modal.addComponents(
    new ActionRowBuilder().addComponents(input)
  );

  return modal;
}

function radioModal(profile) {
  const modal = new ModalBuilder()
    .setCustomId("radio_transmit_modal")
    .setTitle("راديو الطوارئ");

  const freq = new TextInputBuilder()
    .setCustomId("radio_freq_input")
    .setLabel("التردد")
    .setStyle(TextInputStyle.Short)
    .setValue(profile.radioFreq)
    .setRequired(true);

  const message = new TextInputBuilder()
    .setCustomId("radio_msg_input")
    .setLabel("نص البلاغ")
    .setStyle(TextInputStyle.Paragraph)
    .setRequired(true);

  modal.addComponents(
    new ActionRowBuilder().addComponents(freq),
    new ActionRowBuilder().addComponents(message)
  );

  return modal;
}

function nooseDmModal() {
  const modal = new ModalBuilder()
    .setCustomId("noose_dm_modal")
    .setTitle("NOOSE SOS // PRIVATE ALERT");

  const title = new TextInputBuilder()
    .setCustomId("noose_dm_title")
    .setLabel("عنوان التحذير")
    .setPlaceholder("تحذير أمني عاجل")
    .setStyle(TextInputStyle.Short)
    .setMaxLength(100)
    .setRequired(true);

  const message = new TextInputBuilder()
    .setCustomId("noose_dm_message")
    .setLabel("نص التحذير")
    .setPlaceholder("اكتب التحذير هنا...")
    .setStyle(TextInputStyle.Paragraph)
    .setMaxLength(1000)
    .setRequired(true);

  modal.addComponents(
    new ActionRowBuilder().addComponents(title),
    new ActionRowBuilder().addComponents(message)
  );

  return modal;
}

// ===============================
// PERMANENT PANEL
// ===============================

async function ensurePermanentPanel() {
  try {
    const channel = await client.channels.fetch(CHANNEL_ID);

    if (!channel || !channel.isTextBased() || !channel.messages) {
      console.error("Panel channel is not a text channel.");
      return;
    }

    let panelMessage = null;

    if (data.panelMessageId) {
      panelMessage = await channel.messages
        .fetch(data.panelMessageId)
        .catch(() => null);
    }

    if (!panelMessage) {
      const recent = await channel.messages.fetch({ limit: 50 });

      panelMessage = recent.find(message =>
        message.author.id === client.user.id &&
        message.embeds.some(embed =>
          embed.title === "UNKNOWN PATH // MAIN ACCESS"
        )
      ) || null;
    }

    const payload = {
      embeds: [panelEmbed()],
      components: panelComponents(),
      attachments: [],
      files: [imageFile("main")],
      allowedMentions: { parse: [] }
    };

    if (panelMessage) {
      await panelMessage.edit(payload);
    } else {
      panelMessage = await channel.send(payload);
    }

    data.panelMessageId = panelMessage.id;
    saveData();

    console.log("Permanent UNKNOWN PATH panel is ready.");
  } catch (error) {
    console.error("Permanent panel error:", error);
  }
}

// ===============================
// SLASH COMMAND
// ===============================

const command = new SlashCommandBuilder()
  .setName("ette")
  .setDescription("فتح بوابة UNKNOWN PATH");

client.once("clientReady", async () => {
  console.log(`Online: ${client.user.tag}`);

  try {
    const rest = new REST({ version: "10" }).setToken(TOKEN);

    await rest.put(
      Routes.applicationCommands(client.user.id),
      { body: [command.toJSON()] }
    );

    await ensurePermanentPanel();

    console.log("UNKNOWN PATH • ETTE is ready.");
  } catch (error) {
    console.error("Startup error:", error);
  }
});

// ===============================
// INTERACTIONS
// ===============================

client.on("interactionCreate", async interaction => {
  try {
    // SLASH COMMAND
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName !== "ette") return;

      await replyView(
        interaction,
        lockedEmbed(),
        accessComponents(),
        "keypad"
      );

      return;
    }

    // BUTTONS
    if (interaction.isButton()) {
      const profile = getProfile(interaction.user.id);

      if (interaction.customId === "open_access_modal") {
        const isAccessScreen = interaction.message?.embeds?.some(
          embed => embed.title === "UNKNOWN PATH // SECURE ACCESS"
        );

        if (isAccessScreen) {
          await interaction.showModal(accessModal());
        } else {
          await replyView(
            interaction,
            lockedEmbed(),
            accessComponents(),
            "keypad"
          );
        }

        return;
      }

      if (interaction.customId === "back_to_menu") {
        await updateView(
          interaction,
          mainMenuEmbed(),
          mainMenuComponents(),
          "terminal"
        );
        return;
      }

      // NOOSE: SUBSCRIBE / UNSUBSCRIBE
      if (interaction.customId === "noose_subscribe") {
        if (data.dmSubscribers[interaction.user.id]) {
          delete data.dmSubscribers[interaction.user.id];
        } else {
          data.dmSubscribers[interaction.user.id] = {
            guildId: interaction.guildId,
            joinedAt: Date.now()
          };
        }

        saveData();

        await updateView(
          interaction,
          nooseEmbed(),
          nooseComponents(interaction.user.id)
        );

        return;
      }

      // NOOSE: OPEN PRIVATE ALERT FORM
      if (interaction.customId === "noose_dm_btn") {
        if (!canOperate(interaction)) {
          await interaction.reply({
            content: "ليس لديك تصريح لإرسال التحذيرات.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        await interaction.showModal(nooseDmModal());
        return;
      }

      // NOOSE: CANCEL PRIVATE ALERT
      if (interaction.customId === "noose_dm_cancel") {
        pendingDmAlerts.delete(interaction.user.id);

        await interaction.update({
          content: "تم إلغاء إرسال التحذير.",
          embeds: [],
          components: []
        });

        return;
      }

      // NOOSE: CONFIRM PRIVATE ALERT
      if (interaction.customId === "noose_dm_confirm") {
        if (!canOperate(interaction)) {
          await interaction.reply({
            content: "ليس لديك تصريح لإرسال التحذيرات.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        const pending = pendingDmAlerts.get(interaction.user.id);

        if (!pending || pending.guildId !== interaction.guildId) {
          await interaction.reply({
            content: "انتهت صلاحية طلب التحذير. أعد كتابة التحذير.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        const now = Date.now();
        const previous = data.lastDmAlert[interaction.guildId] || 0;
        const remaining = DM_ALERT_COOLDOWN_MS - (now - previous);

        if (remaining > 0) {
          await interaction.reply({
            content: `انتظر ${Math.ceil(remaining / 1000)} ثانية قبل إرسال تحذير آخر.`,
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        pendingDmAlerts.delete(interaction.user.id);

        await interaction.update({
          content: "بدأ إرسال التحذير للمشتركين. يرجى الانتظار...",
          embeds: [],
          components: []
        });

        const recipientIds = Object.entries(data.dmSubscribers)
          .filter(([, info]) => info?.guildId === interaction.guildId)
          .map(([userId]) => userId)
          .slice(0, MAX_DM_RECIPIENTS);

        let sent = 0;
        let failed = 0;

        const alertEmbed = footer(
          new EmbedBuilder()
            .setColor("#cc0000")
            .setTitle(`🚨 ${pending.title}`)
            .setDescription(pending.message)
            .addFields({
              name: "الجهة المرسلة",
              value: "NOOSE SOS • UNKNOWN PATH"
            })
            .setTimestamp()
        );

        for (const userId of recipientIds) {
          try {
            const user = await client.users.fetch(userId);
            await user.send({ embeds: [alertEmbed] });
            sent++;
          } catch (error) {
            failed++;
          }

          await new Promise(resolve => setTimeout(resolve, DM_DELAY_MS));
        }

        data.lastDmAlert[interaction.guildId] = Date.now();
        saveData();

        const totalSubscribers = Object.values(data.dmSubscribers)
          .filter(info => info?.guildId === interaction.guildId)
          .length;

        const notProcessed = Math.max(
          0,
          totalSubscribers - recipientIds.length
        );

        await interaction.followUp({
          content:
            "🚨 **تقرير إرسال التحذير الخاص**\n\n" +
            `✅ تم الإرسال: ${sent}\n` +
            `❌ تعذر الإرسال: ${failed}\n` +
            `📨 عدد المستهدفين: ${recipientIds.length}\n` +
            `⏭️ لم تتم معالجتهم بسبب حد الدفعة: ${notProcessed}\n\n` +
            "الإرسال مخصص لمن اختاروا الاشتراك فقط. وقد يتعذر الوصول لمن أغلقوا الرسائل الخاصة.",
          flags: MessageFlags.Ephemeral
        });

        return;
      }

      // POWER
      if (
        interaction.customId === "power_off_btn" ||
        interaction.customId === "power_on_btn"
      ) {
        if (!canOperate(interaction)) {
          await interaction.reply({
            content: "ليس لديك صلاحية التحكم بشبكة الكهرباء.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        data.powerState[profile.selectedCity] =
          interaction.customId === "power_on_btn";

        saveData();

        await updateView(
          interaction,
          powerEmbed(profile),
          powerComponents(profile)
        );

        return;
      }

      // RADIO
      if (interaction.customId === "radio_transmit_btn") {
        await interaction.showModal(radioModal(profile));
        return;
      }

      // COLLECT RESOURCES
      if (interaction.customId === "rocket_collect") {
        if (data.project.launched) {
          await interaction.reply({
            content: "تم إغلاق المشروع بعد إطلاق المحاكاة.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        const now = Date.now();
        const remaining =
          COLLECT_COOLDOWN_MS - (now - profile.lastCollect);

        if (remaining > 0) {
          await interaction.reply({
            content:
              `انتظر ${Math.ceil(remaining / 1000)} ثانية قبل جمع موارد جديدة.`,
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        const key =
          RESOURCE_KEYS[Math.floor(Math.random() * RESOURCE_KEYS.length)];

        profile.inventory[key] =
          (profile.inventory[key] || 0) + 1;

        profile.lastCollect = now;

        saveData();

        const embed = rocketEmbed().setDescription(
          rocketEmbed().data.description +
          `\n\n🎉 **حصلت على:** ${RESOURCES[key].emoji} ${RESOURCES[key].name}`
        );

        await updateView(
          interaction,
          embed,
          rocketComponents(),
          "rocket"
        );

        return;
      }

      // PERSONAL INVENTORY
      if (interaction.customId === "rocket_inventory") {
        await updateView(
          interaction,
          personalInventoryEmbed(profile),
          [
            new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId("rocket_back")
                .setLabel("العودة للمشروع")
                .setStyle(ButtonStyle.Secondary)
            )
          ]
        );

        return;
      }

      if (interaction.customId === "rocket_back") {
        await updateView(
          interaction,
          rocketEmbed(),
          rocketComponents(),
          "rocket"
        );

        return;
      }

      // LAUNCH SIMULATION
      if (interaction.customId === "rocket_launch") {
        if (!canOperate(interaction)) {
          await interaction.reply({
            content: "ليس لديك تصريح لإدارة إطلاق المحاكاة.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        if (getProjectProgress() < 100 || data.project.launched) {
          await interaction.reply({
            content: "المشروع غير مكتمل أو تم إطلاقه مسبقاً.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        await updateView(
          interaction,
          footer(
            new EmbedBuilder()
              .setColor("#990000")
              .setTitle("🚀 تأكيد إطلاق المحاكاة")
              .setDescription(
                "اكتملت متطلبات المشروع الخيالي.\n\n" +
                "هل تريد تأكيد إطلاق الحدث داخل السيرفر؟"
              )
          ),
          rocketConfirmComponents()
        );

        return;
      }

      if (interaction.customId === "rocket_launch_cancel") {
        await updateView(
          interaction,
          rocketEmbed(),
          rocketComponents(),
          "rocket"
        );

        return;
      }

      if (interaction.customId === "rocket_launch_confirm") {
        if (!canOperate(interaction)) {
          await interaction.reply({
            content: "ليس لديك تصريح لتنفيذ هذه العملية.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        if (getProjectProgress() < 100 || data.project.launched) {
          await interaction.reply({
            content: "لا يمكن تنفيذ الحدث حالياً.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        data.project.launched = true;
        data.project.operationNumber++;
        saveData();

        const announcement = footer(
          new EmbedBuilder()
            .setColor("#cc0000")
            .setTitle("🚀 UNKNOWN PATH // PROJECT COMPLETE")
            .setDescription(
              "**تم إطلاق حدث المحاكاة بنجاح!**\n\n" +
              `**رقم العملية:** #${data.project.operationNumber}\n` +
              "**الحالة:** اكتملت المحاكاة\n" +
              "**نسبة المشروع:** 100%\n" +
              `**المساهمون:** ${Object.keys(data.project.contributors).length}\n\n` +
              "هذا حدث خيالي داخل نظام RP فقط."
            )
            .setTimestamp()
        );

        const channel = interaction.channel;

        if (channel && channel.isTextBased()) {
          await channel.send({ embeds: [announcement] });
        }

        await updateView(
          interaction,
          rocketEmbed(),
          rocketComponents(),
          "rocket"
        );

        return;
      }

      // NOOSE: GLOBAL ALERT
      if (interaction.customId === "noose_alert_btn") {
        if (!canOperate(interaction)) {
          await interaction.reply({
            content: "ليس لديك تصريح لإرسال التنبيه.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        await updateView(
          interaction,
          footer(
            new EmbedBuilder()
              .setColor("#990000")
              .setTitle("تأكيد التنبيه العام")
              .setDescription(
                "هل تريد إرسال إعلان محاكاة إلى أعضاء السيرفر؟"
              )
          ),
          [
            new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId("noose_confirm_global")
                .setLabel("تأكيد")
                .setStyle(ButtonStyle.Danger),

              new ButtonBuilder()
                .setCustomId("noose_cancel_global")
                .setLabel("إلغاء")
                .setStyle(ButtonStyle.Secondary)
            )
          ]
        );

        return;
      }

      if (interaction.customId === "noose_cancel_global") {
        await updateView(
          interaction,
          nooseEmbed(),
          nooseComponents(interaction.user.id)
        );

        return;
      }

      if (interaction.customId === "noose_confirm_global") {
        if (!canOperate(interaction)) {
          await interaction.reply({
            content: "ليس لديك تصريح لإرسال التنبيه.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        const now = Date.now();
        const previous =
          data.lastGlobalAlert[interaction.guildId] || 0;

        const remaining =
          GLOBAL_ALERT_COOLDOWN_MS - (now - previous);

        if (remaining > 0) {
          await interaction.reply({
            content:
              `انتظر ${Math.ceil(remaining / 1000)} ثانية قبل التنبيه التالي.`,
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        const alert = footer(
          new EmbedBuilder()
            .setColor("#cc0000")
            .setTitle("🚨 NOOSE SOS // تنبيه عام")
            .setDescription(
              "تم تفعيل تنبيه محاكاة جديد.\n\n" +
              "**المصدر:** UNKNOWN PATH\n" +
              "**الحالة:** تنبيه RP\n\n" +
              "هذا الإعلان خيالي داخل السيرفر."
            )
            .setTimestamp()
        );

        await interaction.channel.send({
          content: "@everyone",
          embeds: [alert],
          allowedMentions: { parse: ["everyone"] }
        });

        data.lastGlobalAlert[interaction.guildId] = now;
        saveData();

        await updateView(
          interaction,
          nooseEmbed(),
          nooseComponents(interaction.user.id)
        );

        return;
      }
    }

    // SELECT MENUS
    if (interaction.isStringSelectMenu()) {
      const profile = getProfile(interaction.user.id);

      if (interaction.customId === "main_menu") {
        const selected = interaction.values[0];

        if (selected === "power") {
          await updateView(
            interaction,
            powerEmbed(profile),
            powerComponents(profile)
          );
          return;
        }

        if (selected === "radio") {
          await updateView(
            interaction,
            radioEmbed(profile),
            radioComponents(profile)
          );
          return;
        }

        if (selected === "rocket") {
          await updateView(
            interaction,
            rocketEmbed(),
            rocketComponents(),
            "rocket"
          );
          return;
        }

        if (selected === "noose") {
          await updateView(
            interaction,
            nooseEmbed(),
            nooseComponents(interaction.user.id)
          );
          return;
        }
      }

      // POWER CITY
      if (interaction.customId === "power_city_select") {
        profile.selectedCity = interaction.values[0];

        await updateView(
          interaction,
          powerEmbed(profile),
          powerComponents(profile)
        );

        return;
      }

      // RADIO CHANNEL
      if (interaction.customId === "radio_channel_select") {
        profile.radioChannel = interaction.values[0];

        if (profile.radioChannel === "الموجة العسكرية") {
          profile.radioFreq = "162.40 MHz";
        } else if (
          profile.radioChannel === "موجة الطوارئ المشفرة"
        ) {
          profile.radioFreq = "433.925 MHz";
        } else {
          profile.radioFreq = "148.25 MHz";
        }

        saveData();

        await updateView(
          interaction,
          radioEmbed(profile),
          radioComponents(profile)
        );

        return;
      }

      // DEPOSIT RESOURCE
      if (interaction.customId === "rocket_deposit_select") {
        if (data.project.launched) {
          await interaction.reply({
            content: "المشروع مغلق بعد انتهاء المحاكاة.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        const key = interaction.values[0];
        const amount = profile.inventory[key] || 0;

        if (amount < 1) {
          await interaction.reply({
            content: "لا تملك هذه المادة في مخزونك.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        profile.inventory[key]--;

        data.project.inventory[key] =
          (data.project.inventory[key] || 0) + 1;

        data.project.contributors[interaction.user.id] =
          (data.project.contributors[interaction.user.id] || 0) + 1;

        saveData();

        const embed = rocketEmbed().setDescription(
          rocketEmbed().data.description +
          `\n\n✅ تم إيداع ${RESOURCES[key].name} في مستودع المشروع.`
        );

        await updateView(
          interaction,
          embed,
          rocketComponents(),
          "rocket"
        );

        return;
      }
    }

    // MODALS
    if (interaction.isModalSubmit()) {
      if (interaction.customId === "access_code_modal") {
        const entered = interaction.fields
          .getTextInputValue("access_code_input")
          .trim();

        if (entered !== ACCESS_CODE) {
          await replyView(
            interaction,
            warningEmbed(),
            accessComponents(),
            "warning"
          );
          return;
        }

        await replyView(
          interaction,
          mainMenuEmbed(),
          mainMenuComponents(),
          "terminal"
        );

        return;
      }

      if (interaction.customId === "radio_transmit_modal") {
        const profile = getProfile(interaction.user.id);

        const freq = interaction.fields
          .getTextInputValue("radio_freq_input")
          .trim();

        const msg = interaction.fields
          .getTextInputValue("radio_msg_input")
          .trim();

        profile.radioFreq = freq || profile.radioFreq;
        profile.lastRadioMessage =
          `[${profile.radioChannel} | ${profile.radioFreq}] ${msg}`;

        saveData();

        await replyView(
          interaction,
          radioEmbed(profile),
          radioComponents(profile)
        );

        return;
      }

      // NOOSE: CREATE PRIVATE ALERT
      if (interaction.customId === "noose_dm_modal") {
        if (!canOperate(interaction)) {
          await interaction.reply({
            content: "ليس لديك تصريح لإرسال التحذيرات.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        const title = interaction.fields
          .getTextInputValue("noose_dm_title")
          .trim();

        const message = interaction.fields
          .getTextInputValue("noose_dm_message")
          .trim();

        if (!title || !message) {
          await interaction.reply({
            content: "اكتب عنوان التحذير ونص الرسالة.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        const now = Date.now();
        const previous = data.lastDmAlert[interaction.guildId] || 0;
        const remaining = DM_ALERT_COOLDOWN_MS - (now - previous);

        if (remaining > 0) {
          await interaction.reply({
            content: `انتظر ${Math.ceil(remaining / 1000)} ثانية قبل إرسال تحذير آخر.`,
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        const subscriberCount = Object.values(data.dmSubscribers)
          .filter(info => info?.guildId === interaction.guildId)
          .length;

        if (subscriberCount === 0) {
          await interaction.reply({
            content: "لا يوجد أعضاء مشتركين في تنبيهات الخاص حتى الآن.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        pendingDmAlerts.set(interaction.user.id, {
          guildId: interaction.guildId,
          title,
          message,
          createdAt: Date.now()
        });

        const preview = footer(
          new EmbedBuilder()
            .setColor("#cc0000")
            .setTitle("مراجعة التحذير قبل الإرسال")
            .setDescription(
              `**العنوان:** ${title}\n\n` +
              `**النص:**\n${message}\n\n` +
              `**عدد المشتركين:** ${subscriberCount}\n\n` +
              "راجع الرسالة ثم اختر تأكيد الإرسال أو إلغاء."
            )
            .setTimestamp()
        );

        await interaction.reply({
          embeds: [preview],
          components: nooseConfirmDmComponents(),
          flags: MessageFlags.Ephemeral
        });

        return;
      }
    }

  } catch (error) {
    console.error("Interaction error:", error);

    const message = {
      content: "حدث خطأ أثناء تنفيذ الطلب. راجع سجل الاستضافة.",
      flags: MessageFlags.Ephemeral
    };

    if (interaction.deferred || interaction.replied) {
      await interaction.followUp(message).catch(() => {});
    } else {
      await interaction.reply(message).catch(() => {});
    }
  }
});

// ===============================
// START BOT
// ===============================

if (!TOKEN) {
  console.error("DISCORD_TOKEN is missing.");
} else {
  client.login(TOKEN).catch(error => {
    console.error("Discord login failed:", error);
  });
}
