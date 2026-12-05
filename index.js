const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  UserSelectMenuBuilder,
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

// =====================================================
// UNKNOWN PATH • ETTE — MAIN CONFIGURATION
// =====================================================

const TOKEN = process.env.DISCORD_TOKEN;
const CHANNEL_ID = "1578046863469322564";
const NOOSE_ROLE_ID = process.env.NOOSE_ROLE_ID || "";
const ACCESS_CODE = process.env.ACCESS_CODE || "8.8.8.8";

const GLOBAL_ALERT_COOLDOWN_MS = 5 * 60 * 1000;
const COLLECT_COOLDOWN_MS = 5 * 60 * 1000;
const DM_ALERT_COOLDOWN_MS = 10 * 60 * 1000;
const DM_DELAY_MS = 1000;
const MAX_DM_RECIPIENTS = 500;
const MAX_ARCHIVE_ENTRIES = 200;

const DATA_FILE = path.join(__dirname, "data.json");
const ASSET_DIR = path.join(__dirname, "assets");
const AUDIO_DIR = path.join(ASSET_DIR, "audio");

const IMAGE_FILES = {
  main: path.join(ASSET_DIR, "main.jpg"),
  keypad: path.join(ASSET_DIR, "keypad.jpg"),
  warning: path.join(ASSET_DIR, "warning.jpg"),
  terminal: path.join(ASSET_DIR, "terminal.jpg"),
  rocket: path.join(ASSET_DIR, "rocket.jpg")
};

const AUDIO_FILES = {
  rocket: path.join(AUDIO_DIR, "rocket_launch.wav"),
  alarm: path.join(AUDIO_DIR, "alarm.wav"),
  warning: path.join(AUDIO_DIR, "warning.wav"),
  click: path.join(AUDIO_DIR, "click.wav"),
  system: path.join(AUDIO_DIR, "system_on.wav")
};

// =====================================================
// OPTIONAL IMAGES — missing images will not crash the bot
// =====================================================

function imageFile(name) {
  const filePath = IMAGE_FILES[name];
  if (!filePath || !fs.existsSync(filePath)) return null;
  return { attachment: filePath, name: `${name}.jpg` };
}

function applyImage(embed, name) {
  if (imageFile(name)) embed.setImage(`attachment://${name}.jpg`);
  return embed;
}

async function updateView(interaction, embed, components, imageName = null) {
  const image = imageName ? imageFile(imageName) : null;
  return interaction.update({
    embeds: [embed],
    components,
    attachments: [],
    files: image ? [image] : [],
    allowedMentions: { parse: [] }
  });
}

async function replyView(interaction, embed, components, imageName = null) {
  const image = imageName ? imageFile(imageName) : null;
  return interaction.reply({
    embeds: [embed],
    components,
    flags: MessageFlags.Ephemeral,
    files: image ? [image] : [],
    allowedMentions: { parse: [] }
  });
}

// =====================================================
// GENERATED SOUND EFFECTS — WAV files are created locally
// No extra npm package or manual audio upload is required.
// =====================================================

function makeWav({ duration = 1, sampleRate = 22050, tones = [], volume = 0.25 }) {
  const samples = Math.max(1, Math.floor(duration * sampleRate));
  const dataSize = samples * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < samples; i++) {
    const t = i / sampleRate;
    let sample = 0;
    for (const tone of tones) {
      if (t >= tone.start && t <= tone.end) {
        const local = t - tone.start;
        const fadeIn = Math.min(1, local / (tone.fadeIn || 0.02));
        const fadeOut = Math.min(1, (tone.end - t) / (tone.fadeOut || 0.04));
        const envelope = Math.max(0, Math.min(fadeIn, fadeOut));
        const frequency = typeof tone.frequency === "function"
          ? tone.frequency(t)
          : tone.frequency;
        sample += Math.sin(2 * Math.PI * frequency * t) * envelope * (tone.gain || 1);
      }
    }
    const value = Math.max(-1, Math.min(1, sample * volume));
    buffer.writeInt16LE(Math.round(value * 32767), 44 + i * 2);
  }
  return buffer;
}

function ensureAudioFiles() {
  fs.mkdirSync(AUDIO_DIR, { recursive: true });
  const sounds = {
    rocket: makeWav({
      duration: 3.2,
      volume: 0.34,
      tones: [
        { start: 0, end: 2.9, frequency: t => 90 + t * 180, gain: 0.8, fadeIn: 0.3, fadeOut: 0.4 },
        { start: 0.2, end: 3.1, frequency: t => 48 + t * 95, gain: 0.55, fadeIn: 0.5, fadeOut: 0.5 },
        { start: 2.4, end: 3.15, frequency: 620, gain: 0.18, fadeIn: 0.05, fadeOut: 0.5 }
      ]
    }),
    alarm: makeWav({
      duration: 2.8,
      volume: 0.27,
      tones: [
        { start: 0, end: 2.8, frequency: t => (Math.floor(t * 3) % 2 ? 880 : 660), gain: 0.8, fadeIn: 0.01, fadeOut: 0.02 },
        { start: 0, end: 2.8, frequency: 110, gain: 0.2 }
      ]
    }),
    warning: makeWav({
      duration: 1.8,
      volume: 0.26,
      tones: [
        { start: 0, end: 0.45, frequency: 740, gain: 0.7 },
        { start: 0.58, end: 1.03, frequency: 520, gain: 0.7 },
        { start: 1.16, end: 1.65, frequency: 740, gain: 0.7 }
      ]
    }),
    click: makeWav({
      duration: 0.22,
      volume: 0.22,
      tones: [{ start: 0, end: 0.18, frequency: 1050, gain: 0.8, fadeIn: 0.002, fadeOut: 0.08 }]
    }),
    system: makeWav({
      duration: 1.25,
      volume: 0.22,
      tones: [
        { start: 0.02, end: 0.25, frequency: 440, gain: 0.6 },
        { start: 0.28, end: 0.52, frequency: 660, gain: 0.6 },
        { start: 0.55, end: 0.8, frequency: 880, gain: 0.6 },
        { start: 0.83, end: 1.15, frequency: 1100, gain: 0.6 }
      ]
    })
  };

  for (const [key, buffer] of Object.entries(sounds)) {
    const filePath = AUDIO_FILES[key];
    if (!fs.existsSync(filePath)) fs.writeFileSync(filePath, buffer);
  }
}

function audioFile(name) {
  const filePath = AUDIO_FILES[name];
  if (!filePath || !fs.existsSync(filePath)) return null;
  return { attachment: filePath, name: path.basename(filePath) };
}

ensureAudioFiles();

// =====================================================
// DISCORD CLIENT
// =====================================================

const pendingDmAlerts = new Map();
const pendingIndividualWarnings = new Map();
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages]
});

// =====================================================
// DATABASE — old data.json fields are preserved
// =====================================================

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
    lastDmAlert: {},
    operationLogs: []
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
        powerState: { ...defaults.powerState, ...(saved.powerState || {}) },
        project: { ...defaults.project, ...(saved.project || {}) },
        profiles: saved.profiles || {},
        lastGlobalAlert: saved.lastGlobalAlert || {},
        dmSubscribers: saved.dmSubscribers || {},
        lastDmAlert: saved.lastDmAlert || {},
        operationLogs: Array.isArray(saved.operationLogs) ? saved.operationLogs : []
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
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), "utf8");
  } catch (error) {
    console.error("Database save error:", error);
  }
}

function logOperation(type, description, user) {
  data.operationLogs.unshift({
    type,
    description: String(description).slice(0, 900),
    userId: user?.id || "system",
    username: user?.tag || user?.username || "SYSTEM",
    timestamp: Date.now()
  });
  data.operationLogs = data.operationLogs.slice(0, MAX_ARCHIVE_ENTRIES);
  saveData();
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
  const profile = data.profiles[userId];
  profile.inventory ||= {};
  return profile;
}

// =====================================================
// PROJECT RESOURCES
// =====================================================

const RESOURCES = {
  metal: { name: "سبائك معدنية", emoji: "🔩", required: 10 },
  electronic: { name: "إلكترونيات", emoji: "💻", required: 10 },
  fuel: { name: "وقود محاكاة", emoji: "🛢️", required: 10 },
  control: { name: "وحدات تحكم خيالية", emoji: "🎛️", required: 10 },
  rare: { name: "قطع نادرة", emoji: "💎", required: 10 }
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

function resourceList(inventory = {}) {
  return RESOURCE_KEYS.map(key => {
    const item = RESOURCES[key];
    return `${item.emoji} **${item.name}:** ${inventory[key] || 0}`;
  }).join("\n");
}

// =====================================================
// PERMISSIONS + HELPERS
// =====================================================

function canOperate(interaction) {
  if (!interaction.inGuild() || !interaction.member) return false;
  const isOwner = interaction.guild?.ownerId === interaction.user.id;
  const hasManagerPermission = Boolean(
    interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) ||
    interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
  );
  const roles = interaction.member.roles;
  const hasNooseRole = Boolean(
    NOOSE_ROLE_ID && (
      roles?.cache?.has?.(NOOSE_ROLE_ID) ||
      (Array.isArray(roles) && roles.includes(NOOSE_ROLE_ID))
    )
  );
  return Boolean(isOwner || hasManagerPermission || hasNooseRole);
}

function footer(embed) {
  return embed.setFooter({ text: "UNKNOWN PATH • ETTE" });
}

function safeText(value, max = 1000) {
  return String(value ?? "").replace(/@everyone|@here/g, "@\u200b").slice(0, max);
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function sendUserAudio(user, embed, soundName) {
  const file = audioFile(soundName);
  const payload = { embeds: [embed], allowedMentions: { parse: [] } };
  if (file) payload.files = [file];
  return user.send(payload);
}

async function sendToSubscribers(guildId, embed, soundName) {
  const recipientIds = Object.entries(data.dmSubscribers)
    .filter(([, info]) => info?.guildId === guildId)
    .map(([userId]) => userId)
    .slice(0, MAX_DM_RECIPIENTS);

  let sent = 0;
  let failed = 0;
  for (const userId of recipientIds) {
    try {
      const user = await client.users.fetch(userId);
      await sendUserAudio(user, embed, soundName);
      sent++;
    } catch (error) {
      failed++;
    }
    await sleep(DM_DELAY_MS);
  }

  const totalSubscribers = Object.values(data.dmSubscribers)
    .filter(info => info?.guildId === guildId).length;
  return {
    sent,
    failed,
    processed: recipientIds.length,
    notProcessed: Math.max(0, totalSubscribers - recipientIds.length),
    total: totalSubscribers
  };
}

function reportText(report) {
  return `✅ تم الإرسال: ${report.sent}\n❌ تعذر الإرسال: ${report.failed}\n📨 تمت معالجة: ${report.processed}\n⏭️ لم تتم معالجتهم بسبب حد الدفعة: ${report.notProcessed}\n👥 إجمالي المشتركين: ${report.total}`;
}

// =====================================================
// EMBEDS
// =====================================================

function panelEmbed() {
  return applyImage(footer(new EmbedBuilder()
    .setColor("#990000")
    .setTitle("UNKNOWN PATH // MAIN ACCESS")
    .setDescription(
      "مرحباً بك في منظومة الطريق المجهول.\n\n" +
      "تم تجهيز النظام المركزي.\n" +
      "جميع الأنظمة تعمل داخل محاكاة السيرفر.\n\n" +
      "اضغط على زر الدخول للوصول إلى الواجهة الخاصة بك."
    )
    .addFields(
      { name: "حالة المنظومة", value: "🟢 متصلة", inline: true },
      { name: "نظام الحماية", value: "🔒 مفعل", inline: true }
    )
    .setTimestamp()), "main");
}

function lockedEmbed() {
  return applyImage(footer(new EmbedBuilder()
    .setColor("#30363d")
    .setTitle("UNKNOWN PATH // SECURE ACCESS")
    .setDescription("تم قفل واجهة التحكم.\nأدخل رمز الوصول للمتابعة.")), "keypad");
}

function warningEmbed() {
  return applyImage(footer(new EmbedBuilder()
    .setColor("#cc0000")
    .setTitle("ACCESS DENIED")
    .setDescription("تم رفض الوصول إلى المنظومة.\n\nرمز الدخول غير صحيح.\nيرجى المحاولة مرة أخرى.")), "warning");
}

function mainMenuEmbed() {
  return applyImage(footer(new EmbedBuilder()
    .setColor("#990000")
    .setTitle("UNKNOWN PATH")
    .setDescription("تم التحقق من الهوية بنجاح.\nتم فتح منظومة ETTE.\n\nاختر القسم المطلوب من القائمة.")), "terminal");
}

function powerEmbed(profile) {
  const states = Object.entries(data.powerState).map(([city, enabled]) =>
    `${enabled ? "🟢" : "🔴"} ${city}: ${enabled ? "متصلة" : "منقطعة"}`
  ).join("\n");
  return footer(new EmbedBuilder().setColor("#990000").setTitle("إدارة شبكة الكهرباء")
    .setDescription(`المدينة المحددة: **${profile.selectedCity}**\n\n**حالة الشبكة:**\n${states}`));
}

function radioEmbed(profile) {
  return footer(new EmbedBuilder().setColor("#168b38").setTitle("راديو الطوارئ")
    .setDescription(`**الموجة:** ${profile.radioChannel}\n**التردد:** ${profile.radioFreq}\n**حالة الجهاز:** متصل\n\n**آخر بث:**\n${safeText(profile.lastRadioMessage, 800)}`));
}

function rocketEmbed() {
  const percent = getProjectProgress();
  const status = data.project.launched ? "🚀 تمت المحاكاة" : percent >= 100 ? "🟢 المشروع مكتمل" : "🟡 المشروع قيد التطوير";
  return applyImage(footer(new EmbedBuilder().setColor("#990000").setTitle("UNKNOWN PATH // ROCKET PROJECT")
    .setDescription(
      "**مشروع خيالي داخل السيرفر فقط**\n\n" +
      `**حالة المشروع:** ${status}\n**نسبة الإنجاز:** ${percent}%\n${progressBar(percent)}\n\n` +
      "**الموارد المطلوبة:**\n" + resourceList(data.project.inventory) +
      `\n\n**عدد المساهمين:** ${Object.keys(data.project.contributors).length}`
    ).setTimestamp()), "rocket");
}

function personalInventoryEmbed(profile) {
  return footer(new EmbedBuilder().setColor("#990000").setTitle("🎒 المخزون الشخصي")
    .setDescription("**الموارد التي جمعتها:**\n\n" + resourceList(profile.inventory)));
}

function nooseEmbed() {
  const count = Object.values(data.dmSubscribers).filter(info => info?.guildId).length;
  return footer(new EmbedBuilder().setColor("#990000").setTitle("NOOSE SOS")
    .setDescription(
      "مركز الإنذار العام.\n\n" +
      "التنبيهات تصل برسائل خاصة للأعضاء المشتركين فقط.\n" +
      `**عدد المشتركين في تنبيهات الخاص:** ${count}\n\n` +
      "يمكن للمصرح لهم إرسال إنذار للمشتركين أو تحذير عضو محدد."
    ));
}

function archiveEmbed() {
  const entries = data.operationLogs.slice(0, 12);
  const description = entries.length
    ? entries.map((entry, index) => {
        const date = new Date(entry.timestamp).toLocaleString("en-GB", { timeZone: "Asia/Riyadh" });
        return `**${index + 1}. ${safeText(entry.type, 60)}**\n${safeText(entry.description, 220)}\n<@${entry.userId}> • ${date}`;
      }).join("\n\n")
    : "لا توجد عمليات مسجلة حتى الآن.";
  return footer(new EmbedBuilder().setColor("#101010").setTitle("⬛ BLACK ARCHIVE // سجل العمليات")
    .setDescription(description).setTimestamp());
}

// =====================================================
// COMPONENTS
// =====================================================

function panelComponents() {
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("open_access_modal").setLabel("دخول المنظومة").setEmoji("🔐").setStyle(ButtonStyle.Danger)
  )];
}

function accessComponents() {
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("open_access_modal").setLabel("إدخال رمز الوصول").setEmoji("🔑").setStyle(ButtonStyle.Danger)
  )];
}

function mainMenuComponents() {
  const menu = new StringSelectMenuBuilder().setCustomId("main_menu").setPlaceholder("اختر نظام التحكم").addOptions(
    { label: "إدارة شبكة الكهرباء", value: "power", description: "حالة كهرباء المدن" },
    { label: "راديو الطوارئ", value: "radio", description: "الموجات والبلاغات" },
    { label: "مشروع الصاروخ", value: "rocket", description: "جمع الموارد وتطوير المشروع" },
    { label: "NOOSE SOS", value: "noose", description: "مركز الإنذار والمحاكاة" }
  );
  return [new ActionRowBuilder().addComponents(menu)];
}

function powerComponents(profile) {
  const select = new StringSelectMenuBuilder().setCustomId("power_city_select").setPlaceholder("اختر المدينة")
    .addOptions(...Object.keys(data.powerState).map(city => ({ label: city, value: city, default: profile.selectedCity === city })));
  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("power_off_btn").setLabel("قطع الكهرباء").setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId("power_on_btn").setLabel("إعادة الكهرباء").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId("back_to_menu").setLabel("الرئيسية").setStyle(ButtonStyle.Secondary)
  );
  return [new ActionRowBuilder().addComponents(select), buttons];
}

function radioComponents(profile) {
  const select = new StringSelectMenuBuilder().setCustomId("radio_channel_select").setPlaceholder("اختر موجة الراديو").addOptions(
    { label: "الموجة العسكرية", value: "الموجة العسكرية", default: profile.radioChannel === "الموجة العسكرية" },
    { label: "الموجة العامة", value: "الموجة العامة", default: profile.radioChannel === "الموجة العامة" },
    { label: "موجة الطوارئ المشفرة", value: "موجة الطوارئ المشفرة", default: profile.radioChannel === "موجة الطوارئ المشفرة" }
  );
  return [new ActionRowBuilder().addComponents(select), new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("radio_transmit_btn").setLabel("إرسال بلاغ").setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId("back_to_menu").setLabel("الرئيسية").setStyle(ButtonStyle.Secondary)
  )];
}

function rocketComponents() {
  const ready = getProjectProgress() >= 100 && !data.project.launched;
  const resourceSelect = new StringSelectMenuBuilder().setCustomId("rocket_deposit_select").setPlaceholder("اختر مورداً لإيداعه")
    .addOptions(...RESOURCE_KEYS.map(key => ({ label: RESOURCES[key].name, value: key, emoji: RESOURCES[key].emoji })));
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("rocket_collect").setLabel("جمع موارد").setEmoji("📦").setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId("rocket_inventory").setLabel("مخزوني").setEmoji("🎒").setStyle(ButtonStyle.Secondary)
    ),
    new ActionRowBuilder().addComponents(resourceSelect),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("rocket_launch").setLabel("إطلاق محاكاة").setEmoji("🚀").setStyle(ButtonStyle.Danger).setDisabled(!ready),
      new ButtonBuilder().setCustomId("back_to_menu").setLabel("الرئيسية").setStyle(ButtonStyle.Secondary)
    )
  ];
}

function rocketConfirmComponents() {
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("rocket_launch_confirm").setLabel("تأكيد الإطلاق الخيالي").setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId("rocket_launch_cancel").setLabel("إلغاء").setStyle(ButtonStyle.Secondary)
  )];
}

function nooseComponents(userId) {
  const subscribed = Boolean(data.dmSubscribers[userId]);
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("noose_alert_btn").setLabel("إنذار للمشتركين").setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId("noose_dm_btn").setLabel("رسالة للمشتركين").setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId("noose_individual_btn").setLabel("تحذير عضو").setStyle(ButtonStyle.Secondary)
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("noose_subscribe").setLabel(subscribed ? "إلغاء اشتراك التنبيهات" : "استلام تنبيهات الخاص").setStyle(subscribed ? ButtonStyle.Secondary : ButtonStyle.Success),
      new ButtonBuilder().setCustomId("noose_archive_btn").setLabel("الأرشيف الأسود").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("noose_sound_test").setLabel("تجربة صوت النظام").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId("back_to_menu").setLabel("الرئيسية").setStyle(ButtonStyle.Secondary)
    )
  ];
}

function nooseConfirmDmComponents() {
  return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("noose_dm_confirm").setLabel("تأكيد الإرسال").setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId("noose_dm_cancel").setLabel("إلغاء").setStyle(ButtonStyle.Secondary)
  )];
}

function individualSelectComponents() {
  const select = new UserSelectMenuBuilder().setCustomId("noose_individual_user_select")
    .setPlaceholder("اختر العضو المراد تحذيره").setMinValues(1).setMaxValues(1);
  return [new ActionRowBuilder().addComponents(select)];
}

// =====================================================
// MODALS
// =====================================================

function accessModal() {
  const modal = new ModalBuilder().setCustomId("access_code_modal").setTitle("UNKNOWN PATH // ACCESS");
  const input = new TextInputBuilder().setCustomId("access_code_input").setLabel("أدخل رمز الوصول")
    .setPlaceholder("8.8.8.8").setStyle(TextInputStyle.Short).setMinLength(7).setMaxLength(7).setRequired(true);
  modal.addComponents(new ActionRowBuilder().addComponents(input));
  return modal;
}

function radioModal(profile) {
  const modal = new ModalBuilder().setCustomId("radio_transmit_modal").setTitle("راديو الطوارئ");
  const freq = new TextInputBuilder().setCustomId("radio_freq_input").setLabel("التردد")
    .setStyle(TextInputStyle.Short).setValue(profile.radioFreq).setRequired(true);
  const message = new TextInputBuilder().setCustomId("radio_msg_input").setLabel("نص البلاغ")
    .setStyle(TextInputStyle.Paragraph).setRequired(true);
  modal.addComponents(new ActionRowBuilder().addComponents(freq), new ActionRowBuilder().addComponents(message));
  return modal;
}

function nooseDmModal() {
  const modal = new ModalBuilder().setCustomId("noose_dm_modal").setTitle("NOOSE SOS // PRIVATE ALERT");
  const title = new TextInputBuilder().setCustomId("noose_dm_title").setLabel("عنوان التحذير")
    .setPlaceholder("تحذير أمني عاجل").setStyle(TextInputStyle.Short).setMaxLength(100).setRequired(true);
  const message = new TextInputBuilder().setCustomId("noose_dm_message").setLabel("نص التحذير")
    .setPlaceholder("اكتب التحذير هنا...").setStyle(TextInputStyle.Paragraph).setMaxLength(1000).setRequired(true);
  modal.addComponents(new ActionRowBuilder().addComponents(title), new ActionRowBuilder().addComponents(message));
  return modal;
}

function individualWarningModal() {
  const modal = new ModalBuilder().setCustomId("noose_individual_warning_modal").setTitle("NOOSE // MEMBER WARNING");
  const reason = new TextInputBuilder().setCustomId("individual_warning_reason").setLabel("سبب التحذير")
    .setPlaceholder("اكتب سبب التحذير بوضوح...").setStyle(TextInputStyle.Paragraph).setMaxLength(900).setRequired(true);
  modal.addComponents(new ActionRowBuilder().addComponents(reason));
  return modal;
}

// =====================================================
// PERMANENT PANEL
// =====================================================

async function ensurePermanentPanel() {
  try {
    const channel = await client.channels.fetch(CHANNEL_ID);
    if (!channel || !channel.isTextBased() || !channel.messages) {
      console.error("Panel channel is not a text channel.");
      return;
    }
    let panelMessage = null;
    if (data.panelMessageId) {
      panelMessage = await channel.messages.fetch(data.panelMessageId).catch(() => null);
    }
    if (!panelMessage) {
      const recent = await channel.messages.fetch({ limit: 50 });
      panelMessage = recent.find(message => message.author.id === client.user.id &&
        message.embeds.some(embed => embed.title === "UNKNOWN PATH // MAIN ACCESS")) || null;
    }
    const mainImage = imageFile("main");
    const payload = {
      embeds: [panelEmbed()],
      components: panelComponents(),
      attachments: [],
      files: mainImage ? [mainImage] : [],
      allowedMentions: { parse: [] }
    };
    if (panelMessage) await panelMessage.edit(payload);
    else panelMessage = await channel.send(payload);
    data.panelMessageId = panelMessage.id;
    saveData();
    console.log("Permanent UNKNOWN PATH panel is ready.");
  } catch (error) {
    console.error("Permanent panel error:", error);
  }
}

// =====================================================
// SLASH COMMAND
// =====================================================

const command = new SlashCommandBuilder().setName("ette").setDescription("فتح بوابة UNKNOWN PATH");

client.once("clientReady", async () => {
  console.log(`Online: ${client.user.tag}`);
  try {
    const rest = new REST({ version: "10" }).setToken(TOKEN);
    await rest.put(Routes.applicationCommands(client.user.id), { body: [command.toJSON()] });
    await ensurePermanentPanel();
    console.log("UNKNOWN PATH • ETTE is ready.");
  } catch (error) {
    console.error("Startup error:", error);
  }
});

// =====================================================
// INTERACTIONS
// =====================================================

client.on("interactionCreate", async interaction => {
  try {
    // SLASH COMMAND
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName !== "ette") return;
      await replyView(interaction, lockedEmbed(), accessComponents(), "keypad");
      return;
    }

    // BUTTONS
    if (interaction.isButton()) {
      const profile = getProfile(interaction.user.id);
      const id = interaction.customId;

      if (id === "open_access_modal") {
        const isAccessScreen = interaction.message?.embeds?.some(embed => embed.title === "UNKNOWN PATH // SECURE ACCESS");
        if (isAccessScreen) await interaction.showModal(accessModal());
        else await replyView(interaction, lockedEmbed(), accessComponents(), "keypad");
        return;
      }

      if (id === "back_to_menu") {
        await updateView(interaction, mainMenuEmbed(), mainMenuComponents(), "terminal");
        return;
      }

      if (id === "noose_subscribe") {
        if (data.dmSubscribers[interaction.user.id]) {
          delete data.dmSubscribers[interaction.user.id];
          logOperation("إلغاء اشتراك", "ألغى العضو اشتراكه في تنبيهات الخاص.", interaction.user);
        } else {
          data.dmSubscribers[interaction.user.id] = { guildId: interaction.guildId, joinedAt: Date.now() };
          logOperation("اشتراك تنبيهات", "اشترك العضو في تنبيهات الخاص.", interaction.user);
        }
        saveData();
        await updateView(interaction, nooseEmbed(), nooseComponents(interaction.user.id));
        return;
      }

      if (id === "noose_sound_test") {
        const embed = footer(new EmbedBuilder().setColor("#168b38").setTitle("SYSTEM AUDIO // TEST")
          .setDescription("تم تشغيل ملف اختبار صوت النظام. اضغط على المرفق لتشغيل الصوت."));
        await interaction.reply({ embeds: [embed], files: [audioFile("system"), audioFile("click")].filter(Boolean), flags: MessageFlags.Ephemeral });
        return;
      }

      if (id === "noose_archive_btn") {
        await interaction.reply({ embeds: [archiveEmbed()], flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
        return;
      }

      if (id === "noose_individual_btn") {
        if (!canOperate(interaction)) {
          await interaction.reply({ content: "ليس لديك تصريح لإرسال تحذير فردي.", flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.reply({ content: "اختر العضو الذي تريد إرسال التحذير له:", components: individualSelectComponents(), flags: MessageFlags.Ephemeral });
        return;
      }

      if (id === "noose_dm_btn") {
        if (!canOperate(interaction)) {
          await interaction.reply({ content: "ليس لديك تصريح لإرسال التحذيرات.", flags: MessageFlags.Ephemeral });
          return;
        }
        await interaction.showModal(nooseDmModal());
        return;
      }

      if (id === "noose_dm_cancel") {
        pendingDmAlerts.delete(interaction.user.id);
        await interaction.update({ content: "تم إلغاء إرسال التحذير.", embeds: [], components: [] });
        return;
      }

      if (id === "noose_dm_confirm") {
        if (!canOperate(interaction)) {
          await interaction.reply({ content: "ليس لديك تصريح لإرسال التحذيرات.", flags: MessageFlags.Ephemeral });
          return;
        }
        const pending = pendingDmAlerts.get(interaction.user.id);
        if (!pending || pending.guildId !== interaction.guildId) {
          await interaction.reply({ content: "انتهت صلاحية طلب التحذير. أعد كتابة التحذير.", flags: MessageFlags.Ephemeral });
          return;
        }
        const now = Date.now();
        const previous = data.lastDmAlert[interaction.guildId] || 0;
        const remaining = DM_ALERT_COOLDOWN_MS - (now - previous);
        if (remaining > 0) {
          await interaction.reply({ content: `انتظر ${Math.ceil(remaining / 1000)} ثانية قبل إرسال تحذير آخر.`, flags: MessageFlags.Ephemeral });
          return;
        }
        pendingDmAlerts.delete(interaction.user.id);
        await interaction.update({ content: "بدأ إرسال الرسالة للمشتركين...", embeds: [], components: [] });
        const alertEmbed = footer(new EmbedBuilder().setColor("#cc0000").setTitle(`🚨 ${safeText(pending.title, 100)}`)
          .setDescription(safeText(pending.message, 3500)).addFields({ name: "الجهة المرسلة", value: "NOOSE SOS • UNKNOWN PATH" }).setTimestamp());
        const report = await sendToSubscribers(interaction.guildId, alertEmbed, "warning");
        data.lastDmAlert[interaction.guildId] = Date.now();
        logOperation("رسالة للمشتركين", `العنوان: ${pending.title} | ${report.sent} وصلوا، ${report.failed} تعذر إرسالها.`, interaction.user);
        saveData();
        await interaction.followUp({ content: "🚨 **تقرير إرسال الرسالة الخاصة**\n\n" + reportText(report) + "\n\nالإرسال مخصص لمن اختاروا الاشتراك فقط. وقد يتعذر الوصول لمن أغلقوا الرسائل الخاصة.", flags: MessageFlags.Ephemeral });
        return;
      }

      if (id === "power_off_btn" || id === "power_on_btn") {
        if (!canOperate(interaction)) {
          await interaction.reply({ content: "ليس لديك صلاحية التحكم بشبكة الكهرباء.", flags: MessageFlags.Ephemeral });
          return;
        }
        const enabled = id === "power_on_btn";
        data.powerState[profile.selectedCity] = enabled;
        logOperation("شبكة الكهرباء", `${enabled ? "إعادة" : "قطع"} الكهرباء في ${profile.selectedCity}.`, interaction.user);
        saveData();
        await updateView(interaction, powerEmbed(profile), powerComponents(profile));
        return;
      }

      if (id === "radio_transmit_btn") {
        await interaction.showModal(radioModal(profile));
        return;
      }

      if (id === "rocket_collect") {
        if (data.project.launched) {
          await interaction.reply({ content: "تم إغلاق المشروع بعد إطلاق المحاكاة.", flags: MessageFlags.Ephemeral });
          return;
        }
        const now = Date.now();
        const remaining = COLLECT_COOLDOWN_MS - (now - profile.lastCollect);
        if (remaining > 0) {
          await interaction.reply({ content: `انتظر ${Math.ceil(remaining / 1000)} ثانية قبل جمع موارد جديدة.`, flags: MessageFlags.Ephemeral });
          return;
        }
        const key = RESOURCE_KEYS[Math.floor(Math.random() * RESOURCE_KEYS.length)];
        profile.inventory[key] = (profile.inventory[key] || 0) + 1;
        profile.lastCollect = now;
        logOperation("جمع موارد", `جمع ${RESOURCES[key].name} واحداً.`, interaction.user);
        saveData();
        const embed = rocketEmbed().setDescription(rocketEmbed().data.description + `\n\n🎉 **حصلت على:** ${RESOURCES[key].emoji} ${RESOURCES[key].name}`);
        await updateView(interaction, embed, rocketComponents(), "rocket");
        return;
      }

      if (id === "rocket_inventory") {
        await updateView(interaction, personalInventoryEmbed(profile), [new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId("rocket_back").setLabel("العودة للمشروع").setStyle(ButtonStyle.Secondary)
        )]);
        return;
      }

      if (id === "rocket_back") {
        await updateView(interaction, rocketEmbed(), rocketComponents(), "rocket");
        return;
      }

      if (id === "rocket_launch") {
        if (!canOperate(interaction)) {
          await interaction.reply({ content: "ليس لديك تصريح لإدارة إطلاق المحاكاة.", flags: MessageFlags.Ephemeral });
          return;
        }
        if (getProjectProgress() < 100 || data.project.launched) {
          await interaction.reply({ content: "المشروع غير مكتمل أو تم إطلاقه مسبقاً.", flags: MessageFlags.Ephemeral });
          return;
        }
        await updateView(interaction, footer(new EmbedBuilder().setColor("#990000").setTitle("🚀 تأكيد إطلاق المحاكاة")
          .setDescription("اكتملت متطلبات المشروع الخيالي.\n\nهل تريد تأكيد إطلاق الحدث داخل السيرفر؟")), rocketConfirmComponents());
        return;
      }

      if (id === "rocket_launch_cancel") {
        await updateView(interaction, rocketEmbed(), rocketComponents(), "rocket");
        return;
      }

      if (id === "rocket_launch_confirm") {
        if (!canOperate(interaction)) {
          await interaction.reply({ content: "ليس لديك تصريح لتنفيذ هذه العملية.", flags: MessageFlags.Ephemeral });
          return;
        }
        if (getProjectProgress() < 100 || data.project.launched) {
          await interaction.reply({ content: "لا يمكن تنفيذ الحدث حالياً.", flags: MessageFlags.Ephemeral });
          return;
        }
        data.project.launched = true;
        data.project.operationNumber++;
        logOperation("إطلاق محاكاة", `اكتملت المحاكاة رقم #${data.project.operationNumber}.`, interaction.user);
        saveData();
        const announcement = footer(new EmbedBuilder().setColor("#cc0000").setTitle("🚀 UNKNOWN PATH // PROJECT COMPLETE")
          .setDescription("**تم إطلاق حدث المحاكاة بنجاح!**\n\n" +
            `**رقم العملية:** #${data.project.operationNumber}\n**الحالة:** اكتملت المحاكاة\n**نسبة المشروع:** 100%\n` +
            `**المساهمون:** ${Object.keys(data.project.contributors).length}\n\nهذا حدث خيالي داخل نظام RP فقط.`).setTimestamp());
        if (interaction.channel?.isTextBased()) await interaction.channel.send({ embeds: [announcement], allowedMentions: { parse: [] } });
        await updateView(interaction, rocketEmbed(), rocketComponents(), "rocket");
        const launchDm = footer(new EmbedBuilder().setColor("#cc0000").setTitle("🚀 UNKNOWN PATH // LAUNCH EVENT")
          .setDescription(`تم إطلاق حدث المحاكاة رقم **#${data.project.operationNumber}** داخل السيرفر.\nهذا إشعار خيالي لنظام RP فقط.`).setTimestamp());
        const report = await sendToSubscribers(interaction.guildId, launchDm, "rocket");
        logOperation("إشعار إطلاق", `إشعار الصاروخ: ${report.sent} وصلوا، ${report.failed} تعذر إرسالها.`, interaction.user);
        return;
      }

      if (id === "noose_alert_btn") {
        if (!canOperate(interaction)) {
          await interaction.reply({ content: "ليس لديك تصريح لإرسال التنبيه.", flags: MessageFlags.Ephemeral });
          return;
        }
        await updateView(interaction, footer(new EmbedBuilder().setColor("#990000").setTitle("تأكيد التنبيه للمشتركين")
          .setDescription("سيتم إرسال إنذار خاص برسالة مباشرة إلى الأعضاء المشتركين فقط.\nلن يتم استخدام @everyone.")), [
          new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId("noose_confirm_global").setLabel("تأكيد الإنذار").setStyle(ButtonStyle.Danger),
            new ButtonBuilder().setCustomId("noose_cancel_global").setLabel("إلغاء").setStyle(ButtonStyle.Secondary)
          )
        ]);
        return;
      }

      if (id === "noose_cancel_global") {
        await updateView(interaction, nooseEmbed(), nooseComponents(interaction.user.id));
        return;
      }

      if (id === "noose_confirm_global") {
        if (!canOperate(interaction)) {
          await interaction.reply({ content: "ليس لديك تصريح لإرسال التنبيه.", flags: MessageFlags.Ephemeral });
          return;
        }
        const now = Date.now();
        const previous = data.lastGlobalAlert[interaction.guildId] || 0;
        const remaining = GLOBAL_ALERT_COOLDOWN_MS - (now - previous);
        if (remaining > 0) {
          await interaction.reply({ content: `انتظر ${Math.ceil(remaining / 1000)} ثانية قبل التنبيه التالي.`, flags: MessageFlags.Ephemeral });
          return;
        }
        const alert = footer(new EmbedBuilder().setColor("#cc0000").setTitle("🚨 NOOSE SOS // إنذار عاجل")
          .setDescription("تم تفعيل إنذار محاكاة جديد.\n\n**المصدر:** UNKNOWN PATH\n**الحالة:** تنبيه RP\n\nهذا الإنذار خيالي داخل السيرفر.")
          .setTimestamp());
        await interaction.update({ content: "بدأ إرسال الإنذار للمشتركين...", embeds: [], components: [] });
        const report = await sendToSubscribers(interaction.guildId, alert, "alarm");
        data.lastGlobalAlert[interaction.guildId] = Date.now();
        logOperation("إنذار للمشتركين", `إنذار عام خاص: ${report.sent} وصلوا، ${report.failed} تعذر إرسالها.`, interaction.user);
        saveData();
        await interaction.followUp({ content: "🚨 **تقرير الإنذار الخاص**\n\n" + reportText(report) + "\n\nتم الإرسال برسائل خاصة للمشتركين فقط، دون منشن عام.", flags: MessageFlags.Ephemeral });
        return;
      }
    }

    // STRING SELECT MENUS
    if (interaction.isStringSelectMenu()) {
      const profile = getProfile(interaction.user.id);
      if (interaction.customId === "main_menu") {
        const selected = interaction.values[0];
        if (selected === "power") return updateView(interaction, powerEmbed(profile), powerComponents(profile));
        if (selected === "radio") return updateView(interaction, radioEmbed(profile), radioComponents(profile));
        if (selected === "rocket") return updateView(interaction, rocketEmbed(), rocketComponents(), "rocket");
        if (selected === "noose") return updateView(interaction, nooseEmbed(), nooseComponents(interaction.user.id));
      }
      if (interaction.customId === "power_city_select") {
        profile.selectedCity = interaction.values[0];
        saveData();
        return updateView(interaction, powerEmbed(profile), powerComponents(profile));
      }
      if (interaction.customId === "radio_channel_select") {
        profile.radioChannel = interaction.values[0];
        if (profile.radioChannel === "الموجة العسكرية") profile.radioFreq = "162.40 MHz";
        else if (profile.radioChannel === "موجة الطوارئ المشفرة") profile.radioFreq = "433.925 MHz";
        else profile.radioFreq = "148.25 MHz";
        saveData();
        return updateView(interaction, radioEmbed(profile), radioComponents(profile));
      }
      if (interaction.customId === "rocket_deposit_select") {
        if (data.project.launched) {
          await interaction.reply({ content: "المشروع مغلق بعد انتهاء المحاكاة.", flags: MessageFlags.Ephemeral });
          return;
        }
        const key = interaction.values[0];
        const amount = profile.inventory[key] || 0;
        if (amount < 1) {
          await interaction.reply({ content: "لا تملك هذه المادة في مخزونك.", flags: MessageFlags.Ephemeral });
          return;
        }
        profile.inventory[key]--;
        data.project.inventory[key] = (data.project.inventory[key] || 0) + 1;
        data.project.contributors[interaction.user.id] = (data.project.contributors[interaction.user.id] || 0) + 1;
        logOperation("إيداع موارد", `أودع ${RESOURCES[key].name} في مستودع المشروع.`, interaction.user);
        saveData();
        const embed = rocketEmbed().setDescription(rocketEmbed().data.description + `\n\n✅ تم إيداع ${RESOURCES[key].name} في مستودع المشروع.`);
        await updateView(interaction, embed, rocketComponents(), "rocket");
        return;
      }
    }

    // USER SELECT MENU — INDIVIDUAL WARNING TARGET
    if (interaction.isUserSelectMenu() && interaction.customId === "noose_individual_user_select") {
      if (!canOperate(interaction)) {
        await interaction.reply({ content: "ليس لديك تصريح لإرسال تحذير فردي.", flags: MessageFlags.Ephemeral });
        return;
      }
      const targetId = interaction.values[0];
      if (targetId === interaction.user.id) {
        await interaction.reply({ content: "لا يمكنك اختيار نفسك للتحذير.", flags: MessageFlags.Ephemeral });
        return;
      }
      pendingIndividualWarnings.set(interaction.user.id, { guildId: interaction.guildId, targetId, createdAt: Date.now() });
      await interaction.showModal(individualWarningModal());
      return;
    }

    // MODALS
    if (interaction.isModalSubmit()) {
      if (interaction.customId === "access_code_modal") {
        const entered = interaction.fields.getTextInputValue("access_code_input").trim();
        if (entered !== ACCESS_CODE) {
          await replyView(interaction, warningEmbed(), accessComponents(), "warning");
          return;
        }
        await replyView(interaction, mainMenuEmbed(), mainMenuComponents(), "terminal");
        return;
      }

      if (interaction.customId === "radio_transmit_modal") {
        const profile = getProfile(interaction.user.id);
        const freq = interaction.fields.getTextInputValue("radio_freq_input").trim();
        const msg = interaction.fields.getTextInputValue("radio_msg_input").trim();
        profile.radioFreq = freq || profile.radioFreq;
        profile.lastRadioMessage = `[${profile.radioChannel} | ${profile.radioFreq}] ${msg}`;
        logOperation("بث راديو", `تم بث بلاغ على ${profile.radioChannel} (${profile.radioFreq}).`, interaction.user);
        saveData();
        await replyView(interaction, radioEmbed(profile), radioComponents(profile));
        return;
      }

      if (interaction.customId === "noose_dm_modal") {
        if (!canOperate(interaction)) {
          await interaction.reply({ content: "ليس لديك تصريح لإرسال التحذيرات.", flags: MessageFlags.Ephemeral });
          return;
        }
        const title = interaction.fields.getTextInputValue("noose_dm_title").trim();
        const message = interaction.fields.getTextInputValue("noose_dm_message").trim();
        if (!title || !message) {
          await interaction.reply({ content: "اكتب عنوان التحذير ونص الرسالة.", flags: MessageFlags.Ephemeral });
          return;
        }
        const now = Date.now();
        const previous = data.lastDmAlert[interaction.guildId] || 0;
        const remaining = DM_ALERT_COOLDOWN_MS - (now - previous);
        if (remaining > 0) {
          await interaction.reply({ content: `انتظر ${Math.ceil(remaining / 1000)} ثانية قبل إرسال رسالة أخرى.`, flags: MessageFlags.Ephemeral });
          return;
        }
        const subscriberCount = Object.values(data.dmSubscribers).filter(info => info?.guildId === interaction.guildId).length;
        if (subscriberCount === 0) {
          await interaction.reply({ content: "لا يوجد أعضاء مشتركين في تنبيهات الخاص حتى الآن.", flags: MessageFlags.Ephemeral });
          return;
        }
        pendingDmAlerts.set(interaction.user.id, { guildId: interaction.guildId, title, message, createdAt: Date.now() });
        const preview = footer(new EmbedBuilder().setColor("#cc0000").setTitle("مراجعة الرسالة قبل الإرسال")
          .setDescription(`**العنوان:** ${safeText(title, 100)}\n\n**النص:**\n${safeText(message, 1000)}\n\n**عدد المشتركين:** ${subscriberCount}\n\nراجع الرسالة ثم اختر تأكيد الإرسال أو إلغاء.`).setTimestamp());
        await interaction.reply({ embeds: [preview], components: nooseConfirmDmComponents(), flags: MessageFlags.Ephemeral });
        return;
      }

      if (interaction.customId === "noose_individual_warning_modal") {
        if (!canOperate(interaction)) {
          await interaction.reply({ content: "ليس لديك تصريح لإرسال تحذير فردي.", flags: MessageFlags.Ephemeral });
          return;
        }
        const pending = pendingIndividualWarnings.get(interaction.user.id);
        if (!pending || pending.guildId !== interaction.guildId || Date.now() - pending.createdAt > 5 * 60 * 1000) {
          pendingIndividualWarnings.delete(interaction.user.id);
          await interaction.reply({ content: "انتهت صلاحية اختيار العضو. أعد المحاولة.", flags: MessageFlags.Ephemeral });
          return;
        }
        const reason = interaction.fields.getTextInputValue("individual_warning_reason").trim();
        if (!reason) {
          await interaction.reply({ content: "اكتب سبب التحذير.", flags: MessageFlags.Ephemeral });
          return;
        }
        pendingIndividualWarnings.delete(interaction.user.id);
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const target = await client.users.fetch(pending.targetId).catch(() => null);
        if (!target) {
          await interaction.editReply("تعذر العثور على العضو.");
          return;
        }
        const warning = footer(new EmbedBuilder().setColor("#cc0000").setTitle("⚠️ UNKNOWN PATH // تحذير إداري")
          .setDescription(`تم توجيه تحذير لك من إدارة السيرفر.\n\n**سبب التحذير:**\n${safeText(reason, 900)}\n\n**الجهة:** NOOSE SOS • UNKNOWN PATH`)
          .setTimestamp());
        try {
          await sendUserAudio(target, warning, "warning");
          logOperation("تحذير فردي", `تم إرسال تحذير إلى ${target.tag || target.id}. السبب: ${reason}`, interaction.user);
          await interaction.editReply(`تم إرسال التحذير إلى <@${target.id}> بنجاح.`);
        } catch (error) {
          logOperation("فشل تحذير فردي", `تعذر إرسال تحذير إلى ${target.tag || target.id} بسبب إعدادات الرسائل الخاصة.`, interaction.user);
          await interaction.editReply("تعذر إرسال الرسالة الخاصة. قد يكون العضو أغلق استقبال الرسائل الخاصة من أعضاء السيرفر.");
        }
        return;
      }
    }
  } catch (error) {
    console.error("Interaction error:", error);
    const message = { content: "حدث خطأ أثناء تنفيذ الطلب. راجع سجل الاستضافة.", flags: MessageFlags.Ephemeral };
    if (interaction.deferred || interaction.replied) await interaction.followUp(message).catch(() => {});
    else await interaction.reply(message).catch(() => {});
  }
});

// =====================================================
// START BOT
// =====================================================

if (!TOKEN) {
  console.error("DISCORD_TOKEN is missing.");
} else {
  client.login(TOKEN).catch(error => console.error("Discord login failed:", error));
}
