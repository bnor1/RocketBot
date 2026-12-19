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
  PermissionFlagsBits,
  AttachmentBuilder
} = require('discord.js');

const fs = require('fs');
const path = require('path');

// ========================================
// UNKNOWN PATH | SETTINGS
// ========================================

const TOKEN = process.env.DISCORD_TOKEN;
const CHANNEL_ID = '1578046863469322564';
const NOOSE_ROLE_ID = process.env.NOOSE_ROLE_ID || '';
const ACCESS_CODE = process.env.ACCESS_CODE || '8.8.8.8';

const DATA_FILE = path.join(__dirname, 'data.json');
const ASSET_DIR = path.join(__dirname, 'assets');

const GLOBAL_ALERT_COOLDOWN = 5 * 60 * 1000;
const COLLECT_COOLDOWN = 5 * 60 * 1000;
const PRIVATE_ALERT_COOLDOWN = 10 * 60 * 1000;

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages
  ]
});

// ========================================
// DATA STORAGE
// ========================================

const defaultData = {
  panelMessageId: null,
  power: {
    'Los Santos': true,
    'Sandy Shores': true,
    'Paleto Bay': true
  },
  radio: {
    frequency: '148.25',
    mode: 'PUBLIC'
  },
  project: {
    metal: 0,
    electronic: 0,
    fuel: 0,
    control: 0,
    rare: 0
  },
  inventory: {},
  cooldowns: {},
  dmSubscribers: {},
  archive: [],
  lastGlobalAlert: 0
};

function loadData() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      fs.writeFileSync(DATA_FILE, JSON.stringify(defaultData, null, 2));
      return structuredClone(defaultData);
    }

    const saved = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));

    return {
      ...structuredClone(defaultData),
      ...saved,
      power: {
        ...defaultData.power,
        ...(saved.power || {})
      },
      radio: {
        ...defaultData.radio,
        ...(saved.radio || {})
      },
      project: {
        ...defaultData.project,
        ...(saved.project || {})
      },
      inventory: saved.inventory && typeof saved.inventory === 'object' ? saved.inventory : {},
      cooldowns: saved.cooldowns && typeof saved.cooldowns === 'object' ? saved.cooldowns : {},
      dmSubscribers: saved.dmSubscribers && typeof saved.dmSubscribers === 'object' ? saved.dmSubscribers : {},
      archive: Array.isArray(saved.archive) ? saved.archive : [],
      lastGlobalAlert: Number(saved.lastGlobalAlert) || 0
    };
  } catch (error) {
    console.error('DATA ERROR:', error);
    return structuredClone(defaultData);
  }
}

let data = loadData();

function saveData() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// ========================================
// GENERAL FUNCTIONS
// ========================================

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function makeId() {
  return Math.random().toString(36).slice(2, 10).toUpperCase();
}

function safeText(value, maxLength = 1000) {
  return String(value ?? '')
    .replace(/@everyone/gi, '@\\u200beveryone')
    .replace(/@here/gi, '@\\u200bhere')
    .slice(0, maxLength);
}

function addArchive(title, description) {
  data.archive.unshift({
    id: makeId(),
    title,
    description,
    date: new Date().toISOString()
  });

  data.archive = data.archive.slice(0, 100);
  saveData();
}

function hasPermission(interaction) {
  if (!interaction.guild || !interaction.member) return false;

  const permissions = interaction.member.permissions;

  return (
    interaction.guild.ownerId === interaction.user.id ||
    permissions.has(PermissionFlagsBits.Administrator) ||
    permissions.has(PermissionFlagsBits.ManageGuild) ||
    (NOOSE_ROLE_ID &&
      interaction.member.roles?.cache?.has(NOOSE_ROLE_ID))
  );
}

function unknownEmbed(title, description, color = 0x990000) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(`UNKNOWN PATH // ${title}`)
    .setDescription(description)
    .setFooter({
      text: 'UNKNOWN PATH • ETTE // CLASSIFIED'
    })
    .setTimestamp();
}

function findAsset(name) {
  const extensions = new Set(['.jpg', '.jpeg', '.png', '.webp']);
  const wanted = String(name).toLowerCase();

  if (!fs.existsSync(ASSET_DIR)) {
    console.error('ASSETS DIRECTORY NOT FOUND:', ASSET_DIR);
    return null;
  }

  // Search assets/ and all its subfolders. Ignore audio and non-image files.
  const pending = [ASSET_DIR];

  while (pending.length) {
    const currentDir = pending.pop();
    let entries;

    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch (error) {
      console.warn('ASSET FOLDER READ FAILED:', currentDir, error.message);
      continue;
    }

    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);

      if (entry.isDirectory()) {
        pending.push(fullPath);
        continue;
      }

      if (!entry.isFile()) continue;

      const extension = path.extname(entry.name).toLowerCase();
      const baseName = path.basename(entry.name, extension).toLowerCase();

      if (baseName === wanted && extensions.has(extension)) {
        console.log('IMAGE FOUND:', fullPath);
        return fullPath;
      }
    }
  }

  console.error(`IMAGE NOT FOUND: ${name} (searched all subfolders of assets/)`);
  return null;
}

function imagePayload(embed, name) {
  const file = findAsset(name);
  if (!file) return { embeds: [embed], files: [] };

  const filename = path.basename(file);
  embed.setImage(`attachment://${filename}`);

  return {
    embeds: [embed],
    files: [new AttachmentBuilder(file, { name: filename })]
  };
}

function getCooldown(key, duration) {
  const last = data.cooldowns[key] || 0;
  const remaining = duration - (Date.now() - last);

  return Math.max(0, remaining);
}

function setCooldown(key) {
  data.cooldowns[key] = Date.now();
  saveData();
}

function formatTime(ms) {
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.ceil((ms % 60000) / 1000);

  return `${minutes} دقيقة و ${seconds} ثانية`;
}
// ========================================
// UNKNOWN PATH | MAIN INTERFACE
// ========================================

function mainPanelEmbed() {
  return unknownEmbed(
    'CLASSIFIED TERMINAL',
    [
      'تم إنشاء اتصال غير معروف...',
      '',
      'لا توجد معلومات عن الجهة المرسلة.',
      'بعض الملفات متاحة، والبعض الآخر محظور.',
      '',
      'اختر أحد المسارات للمتابعة.',
      '',
      '```STATUS: CONNECTION ESTABLISHED',
      'SOURCE: UNKNOWN',
      'ACCESS: RESTRICTED```'
        ].join('\n')
  );
}

function accessEmbed() {
  return unknownEmbed(
    'IDENTITY VERIFICATION',
    [
      'تم رصد محاولة اتصال جديدة.',
      '',
      'يلزم إدخال رمز الوصول لمتابعة الاتصال.',
      '',
      '```SOURCE: UNKNOWN',
      'PROTOCOL: ENCRYPTED',
      'STATUS: WAITING```'
    ].join('\n')
  ).setImage('attachment://keypad.jpg');
}

function mainMenuEmbed() {
  return unknownEmbed(
    'UNKNOWN TERMINAL',
    [
      'تم فتح الاتصال بنجاح.',
      '',
      'اختر القسم الذي تريد الوصول إليه:',
      '',
      '01 — شبكة الطاقة',
      '02 — موجات الاتصال',
      '03 — المشروع السري',
      '04 — عمليات NOOSE',
      '05 — الأرشيف الأسود',
      '',
      '```ALL ACTIONS ARE RECORDED```'
    ].join('\n')
  );
}

function warningEmbed(message) {
  return unknownEmbed(
    'ACCESS DENIED',
    [
      'تم رفض طلب الوصول.',
      '',
      `السبب: ${message}`,
      '',
      '```SOURCE: UNKNOWN',
      'SECURITY LEVEL: HIGH```'
    ].join('\n')
  );
}

// ========================================
// MAIN BUTTONS
// ========================================

function panelComponents() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('open_access')
        .setLabel('بدء الاتصال')
        .setEmoji('📡')
        .setStyle(ButtonStyle.Danger)
    )
  ];
}

function mainMenuComponents() {
  return [
    new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('main_menu')
        .setPlaceholder('اختر مسار الوصول...')
        .addOptions(
          {
            label: 'شبكة الطاقة',
            description: 'التحكم في حالة المدن',
            value: 'power',
            emoji: '⚡'
          },
          {
            label: 'موجات الاتصال',
            description: 'الدخول إلى شبكة الراديو',
            value: 'radio',
            emoji: '📻'
          },
          {
            label: 'المشروع السري',
            description: 'الموارد ومراحل المشروع',
            value: 'project',
            emoji: '🚀'
          },
          {
            label: 'عمليات NOOSE',
            description: 'الإنذارات والاتصالات الخاصة',
            value: 'noose',
            emoji: '🛡️'
          },
          {
            label: 'الأرشيف الأسود',
            description: 'عرض الملفات المسجلة',
            value: 'archive',
            emoji: '📁'
          }
        )
    )
  ];
}

function backButton() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('back_main')
        .setLabel('العودة للقائمة')
        .setEmoji('↩️')
        .setStyle(ButtonStyle.Secondary)
    )
  ];
}

// ========================================
// ACCESS MODAL
// ========================================

function accessModal() {
  const modal = new ModalBuilder()
    .setCustomId('access_modal')
    .setTitle('UNKNOWN // VERIFY ACCESS');

  const code = new TextInputBuilder()
    .setCustomId('access_code')
    .setLabel('رمز الوصول')
    .setPlaceholder('أدخل الرمز السري...')
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(50);

  modal.addComponents(
    new ActionRowBuilder().addComponents(code)
  );

  return modal;
}

// ========================================
// POWER NETWORK
// ========================================

function powerEmbed() {
  const cities = Object.entries(data.power);

  const description = cities.map(([city, state]) => {
    return `**${city}**\n${state ? '🟢 الطاقة مستقرة' : '🔴 انقطاع الطاقة'}`;
  }).join('\n\n');

  return unknownEmbed(
    'POWER NETWORK',
    [
      'حالة شبكة الطاقة الحالية:',
      '',
      description,
      '',
      '```NETWORK: UNKNOWN',
      'LIVE STATUS: ACTIVE```'
    ].join('\n')
  );
}

function powerComponents() {
  return [
    new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('power_select')
        .setPlaceholder('اختر المدينة...')
        .addOptions(
          {
            label: 'Los Santos',
            value: 'Los Santos',
            emoji: '🌆'
          },
          {
            label: 'Sandy Shores',
            value: 'Sandy Shores',
            emoji: '🏜️'
          },
          {
            label: 'Paleto Bay',
            value: 'Paleto Bay',
            emoji: '🌲'
          }
        )
    ),
    ...backButton()
  ];
}

// ========================================
// RADIO NETWORK
// ========================================

function radioEmbed() {
  return unknownEmbed(
    'EMERGENCY FREQUENCY',
    [
      `الموجة الحالية: **${data.radio.frequency} MHz**`,
      `نوع الاتصال: **${data.radio.mode}**`,
      '',
      'اختر نوع الموجة:',
      '',
      '🟢 PUBLIC — موجة عامة',
      '🔴 MILITARY — موجة عسكرية',
      '🔐 ENCRYPTED — موجة مشفرة'
    ].join('\n')
  );
}

function radioComponents() {
  return [
    new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('radio_select')
        .setPlaceholder('اختر موجة الاتصال...')
        .addOptions(
          {
            label: 'الموجة العامة',
            value: 'PUBLIC',
            emoji: '🟢'
          },
          {
            label: 'الموجة العسكرية',
            value: 'MILITARY',
            emoji: '🔴'
          },
          {
            label: 'الموجة المشفرة',
            value: 'ENCRYPTED',
            emoji: '🔐'
          }
        )
    ),
    ...backButton()
  ];
}
// ========================================
// UNKNOWN PROJECT | SECRET ROCKET
// ========================================

const PROJECT_REQUIREMENTS = {
  metal: 10,
  electronic: 10,
  fuel: 10,
  control: 10,
  rare: 10
};

const RESOURCE_NAMES = {
  metal: 'المعادن',
  electronic: 'الإلكترونيات',
  fuel: 'الوقود',
  control: 'أنظمة التحكم',
  rare: 'المواد النادرة'
};

function projectEmbed(userId) {
  const inventory = data.inventory[userId] || {
    metal: 0,
    electronic: 0,
    fuel: 0,
    control: 0,
    rare: 0
  };

  const resources = Object.keys(PROJECT_REQUIREMENTS);

  const projectStatus = resources.map(resource => {
    const current = data.project[resource] || 0;
    const required = PROJECT_REQUIREMENTS[resource];

    return `**${RESOURCE_NAMES[resource]}:** ${current}/${required}`;
  }).join('\n');

  const inventoryStatus = resources.map(resource => {
    return `**${RESOURCE_NAMES[resource]}:** ${inventory[resource] || 0}`;
  }).join('\n');

  const complete = resources.every(resource =>
    (data.project[resource] || 0) >= PROJECT_REQUIREMENTS[resource]
  );

  return unknownEmbed(
    'CLASSIFIED PROJECT',
    [
      'تم فتح ملف المشروع السري.',
      '',
      '📦 **الموارد المطلوبة للمشروع**',
      projectStatus,
      '',
      '🎒 **مخزونك الشخصي**',
      inventoryStatus,
      '',
      complete
        ? '🟢 جميع الموارد المطلوبة مكتملة.'
        : '🔴 المشروع لا يزال بحاجة إلى موارد.',
      '',
      '```PROJECT: UNKNOWN',
      `STATUS: ${complete ? 'READY' : 'IN PROGRESS'}`,
      'ACCESS: CLASSIFIED```'
    ].join('\n')
  );
}

function projectComponents(userId) {
  return [
    new ActionRowBuilder().addComponents(
      new StringSelectMenuBuilder()
        .setCustomId('collect_resource')
        .setPlaceholder('اختر مورداً لجمعه...')
        .addOptions(
          {
            label: 'المعادن',
            value: 'metal',
            emoji: '🔩'
          },
          {
            label: 'الإلكترونيات',
            value: 'electronic',
            emoji: '💻'
          },
          {
            label: 'الوقود',
            value: 'fuel',
            emoji: '⛽'
          },
          {
            label: 'أنظمة التحكم',
            value: 'control',
            emoji: '🎛️'
          },
          {
            label: 'المواد النادرة',
            value: 'rare',
            emoji: '💎'
          }
        )
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('deposit_resources')
        .setLabel('إيداع الموارد')
        .setEmoji('📦')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId('launch_project')
        .setLabel('فحص الإطلاق')
        .setEmoji('🚀')
        .setStyle(ButtonStyle.Danger)
    ),
    ...backButton()
  ];
}

function getInventory(userId) {
  if (!data.inventory[userId]) {
    data.inventory[userId] = {
      metal: 0,
      electronic: 0,
      fuel: 0,
      control: 0,
      rare: 0
    };
  }

  return data.inventory[userId];
}

function isProjectComplete() {
  return Object.keys(PROJECT_REQUIREMENTS).every(resource =>
    (data.project[resource] || 0) >= PROJECT_REQUIREMENTS[resource]
  );
}

// ========================================
// ROCKET LAUNCH CONFIRMATION
// ========================================

function launchEmbed() {
  return unknownEmbed(
    'LAUNCH PROTOCOL',
    [
      'تم فتح بروتوكول الإطلاق.',
      '',
      isProjectComplete()
        ? '🟢 جميع الأنظمة جاهزة.'
        : '🔴 لا يمكن بدء الإطلاق. بعض الموارد غير مكتملة.',
      '',
      'هل تريد متابعة عملية الفحص؟',
      '',
      '```WARNING: IRREVERSIBLE OPERATION',
      'SOURCE: UNKNOWN```'
    ].join('\n')
  );
}

function launchComponents() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('confirm_launch')
        .setLabel('تأكيد العملية')
        .setEmoji('🚀')
        .setStyle(ButtonStyle.Danger)
        .setDisabled(!isProjectComplete()),
      new ButtonBuilder()
        .setCustomId('cancel_launch')
        .setLabel('إلغاء')
        .setStyle(ButtonStyle.Secondary)
    )
  ];
}

// ========================================
// PROJECT ARCHIVE RECORDS
// ========================================

function addProjectRecord(title, description) {
  addArchive(
    `PROJECT // ${title}`,
    description
  );
}
// ========================================
// NOOSE | PRIVATE OPERATIONS
// ========================================

function isSubscribed(userId) {
  return Boolean(data.dmSubscribers[userId]);
}

function nooseEmbed(userId) {
  const subscribers = Object.keys(data.dmSubscribers).length;

  return unknownEmbed(
    'NOOSE OPERATIONS',
    [
      'تم فتح قناة العمليات الخاصة.',
      '',
      `عدد المشتركين: **${subscribers}**`,
      `حالة اشتراكك: **${isSubscribed(userId) ? 'مفعل' : 'غير مفعل'}**`,
      '',
      'يمكنك التحكم في التنبيهات الخاصة بك.',
      '',
      '```CHANNEL: PRIVATE',
      'SOURCE: UNKNOWN',
      'ENCRYPTION: ACTIVE```'
    ].join('\n')
  );
}

function nooseComponents(userId) {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('toggle_subscription')
        .setLabel(isSubscribed(userId) ? 'إلغاء الاشتراك' : 'تفعيل الاشتراك')
        .setEmoji('🔔')
        .setStyle(isSubscribed(userId) ? ButtonStyle.Secondary : ButtonStyle.Success),

      new ButtonBuilder()
        .setCustomId('private_alert')
        .setLabel('إرسال تنبيه خاص')
        .setEmoji('📡')
        .setStyle(ButtonStyle.Danger)
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('test_signal')
        .setLabel('اختبار الإشارة')
        .setEmoji('🔊')
        .setStyle(ButtonStyle.Primary)
    ),
    ...backButton()
  ];
}

async function sendPrivateAlert(message) {
  const subscribers = Object.keys(data.dmSubscribers).slice(0, 500);
  let sent = 0;
  let failed = 0;

  for (const userId of subscribers) {
    try {
      const user = await client.users.fetch(userId);

      await user.send({
        embeds: [
          unknownEmbed(
            'INCOMING TRANSMISSION',
            [
              'وصلتك رسالة من جهة مجهولة.',
              '',
              safeText(message),
              '',
              '```SOURCE: UNKNOWN',
              'CHANNEL: PRIVATE```'
            ].join('\n')
          )
        ],
        allowedMentions: { parse: [] }
      });

      sent++;
    } catch {
      failed++;
    }

    await wait(1000);
  }

  return { sent, failed };
}

// ========================================
// BLACK ARCHIVE
// ========================================

function archiveEmbed() {
  const entries = data.archive.slice(0, 10);

  const description = entries.length
    ? entries.map((entry, index) => [
        `**${index + 1}. ${safeText(entry.title, 100)}**`,
        safeText(entry.description, 250),
        `\`${entry.id}\``
      ].join('\n')).join('\n\n')
    : 'لا توجد ملفات محفوظة حتى الآن.';

  return unknownEmbed(
    'BLACK ARCHIVE',
    [
      'الملفات المسجلة في النظام:',
      '',
      description,
      '',
      '```ARCHIVE: ENCRYPTED',
      `TOTAL FILES: ${data.archive.length}`,
      'ACCESS: RESTRICTED```'
    ].join('\n')
  );
}

// ========================================
// SLASH COMMAND
// ========================================

const commands = [
  new SlashCommandBuilder()
    .setName('ette')
    .setDescription('فتح بوابة UNKNOWN PATH')
];

// ========================================
// INTERACTION HANDLER
// ========================================

client.on('interactionCreate', async interaction => {
  try {

    // SLASH COMMAND
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === 'ette') {
        await interaction.reply({
          ...imagePayload(mainPanelEmbed(), 'main'),
          components: panelComponents(),
          allowedMentions: { parse: [] }
        });
      }
      return;
    }

    // BUTTONS
    if (interaction.isButton()) {

      if (interaction.customId === 'open_access') {
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('enter_access_code')
            .setLabel('إدخال رمز الوصول')
            .setEmoji('🔐')
            .setStyle(ButtonStyle.Danger)
        );

        return interaction.reply({
          ...imagePayload(accessEmbed(), 'keypad'),
          components: [row],
          flags: MessageFlags.Ephemeral
        });
      }

      if (interaction.customId === 'enter_access_code') {
        return interaction.showModal(accessModal());
      }

      if (interaction.customId === 'back_main') {
        return interaction.update({
          ...imagePayload(mainMenuEmbed(), 'terminal'),
          components: mainMenuComponents()
        });
      }

      if (interaction.customId === 'toggle_subscription') {
        const userId = interaction.user.id;

        if (isSubscribed(userId)) {
          delete data.dmSubscribers[userId];
        } else {
          data.dmSubscribers[userId] = {
            subscribedAt: Date.now()
          };
        }

        saveData();

        return interaction.update({
          embeds: [nooseEmbed(userId)],
          components: nooseComponents(userId)
        });
      }

      if (interaction.customId === 'private_alert') {
        if (!hasPermission(interaction)) {
          return interaction.reply({
            embeds: [warningEmbed('لا تملك تصريح الوصول.')],
            flags: MessageFlags.Ephemeral
          });
        }

        const modal = new ModalBuilder()
          .setCustomId('private_alert_modal')
          .setTitle('UNKNOWN // PRIVATE SIGNAL');

        const message = new TextInputBuilder()
          .setCustomId('private_message')
          .setLabel('محتوى الإشارة')
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(true)
          .setMaxLength(1000);

        modal.addComponents(
          new ActionRowBuilder().addComponents(message)
        );

        return interaction.showModal(modal);
      }

      if (interaction.customId === 'test_signal') {
        return interaction.reply({
          embeds: [
            unknownEmbed(
              'SIGNAL TEST',
              'تم إرسال إشارة اختبار بنجاح.\n\n`SIGNAL: STABLE`'
            )
          ],
          flags: MessageFlags.Ephemeral
        });
      }

      if (interaction.customId === 'deposit_resources') {
        const inventory = getInventory(interaction.user.id);
        let deposited = 0;

        for (const resource of Object.keys(PROJECT_REQUIREMENTS)) {
          const remaining = Math.max(
            0,
            PROJECT_REQUIREMENTS[resource] - data.project[resource]
          );

          const amount = Math.min(inventory[resource], remaining);

          inventory[resource] -= amount;
          data.project[resource] += amount;
          deposited += amount;
        }

        saveData();

        addProjectRecord(
          'RESOURCE DEPOSIT',
          `تم إيداع ${deposited} وحدة من الموارد.`
        );

        return interaction.update({
          ...imagePayload(projectEmbed(interaction.user.id), 'rocket'),
          components: projectComponents(interaction.user.id)
        });
      }

      if (interaction.customId === 'launch_project') {
        return interaction.update({
          ...imagePayload(launchEmbed(), 'rocket'),
          components: launchComponents()
        });
      }

      if (interaction.customId === 'confirm_launch') {
        if (!hasPermission(interaction)) {
          return interaction.reply({
            embeds: [warningEmbed('لا تملك تصريح تنفيذ العملية.')],
            flags: MessageFlags.Ephemeral
          });
        }

        if (!isProjectComplete()) {
          return interaction.update({
            embeds: [warningEmbed('الموارد المطلوبة غير مكتملة.')],
            components: backButton()
          });
        }

        for (const resource of Object.keys(PROJECT_REQUIREMENTS)) {
          data.project[resource] = 0;
        }

        saveData();

        addProjectRecord(
          'LAUNCH COMPLETED',
          'تم تنفيذ محاكاة إطلاق المشروع.'
        );

        return interaction.update({
          embeds: [
            unknownEmbed(
              'PROJECT EXECUTED',
              'اكتملت عملية المحاكاة.\n\n`STATUS: COMPLETED`'
            )
          ],
          components: backButton()
        });
      }

      if (interaction.customId === 'cancel_launch') {
        return interaction.update({
          ...imagePayload(projectEmbed(interaction.user.id), 'rocket'),
          components: projectComponents(interaction.user.id)
        });
      }
    }

    // MODALS
    if (interaction.isModalSubmit()) {

      if (interaction.customId === 'access_modal') {
        const code = interaction.fields.getTextInputValue('access_code');

        if (code !== ACCESS_CODE) {
          return interaction.reply({
            embeds: [warningEmbed('رمز الوصول غير صحيح.')],
            flags: MessageFlags.Ephemeral
          });
        }

        return interaction.reply({
          ...imagePayload(mainMenuEmbed(), 'terminal'),
          components: mainMenuComponents(),
          flags: MessageFlags.Ephemeral
        });
      }

      if (interaction.customId === 'private_alert_modal') {
        if (!hasPermission(interaction)) {
          return interaction.reply({
            embeds: [warningEmbed('لا تملك تصريح الوصول.')],
            flags: MessageFlags.Ephemeral
          });
        }

        const last = data.cooldowns.globalAlert || 0;

        if (Date.now() - last < PRIVATE_ALERT_COOLDOWN) {
          return interaction.reply({
            content: 'انتظر قبل إرسال إشارة جديدة.',
            flags: MessageFlags.Ephemeral
          });
        }

        data.cooldowns.globalAlert = Date.now();
        saveData();

        await interaction.reply({
          content: 'تم تسجيل الإشارة وبدء الإرسال.',
          flags: MessageFlags.Ephemeral
        });

        const message = interaction.fields.getTextInputValue('private_message');
        const result = await sendPrivateAlert(message);

        return interaction.followUp({
          content: `اكتملت العملية. تم الإرسال: ${result.sent} | تعذر الإرسال: ${result.failed}`,
          flags: MessageFlags.Ephemeral
        });
      }
    }

    // SELECT MENUS
    if (interaction.isStringSelectMenu()) {

      if (interaction.customId === 'main_menu') {
        const selected = interaction.values[0];

        if (selected === 'power') {
          return interaction.update({
            embeds: [powerEmbed()],
            components: powerComponents()
          });
        }

        if (selected === 'radio') {
          return interaction.update({
            embeds: [radioEmbed()],
            components: radioComponents()
          });
        }

        if (selected === 'project') {
          return interaction.update({
            ...imagePayload(projectEmbed(interaction.user.id), 'rocket'),
            components: projectComponents(interaction.user.id)
          });
        }

        if (selected === 'noose') {
          return interaction.update({
            embeds: [nooseEmbed(interaction.user.id)],
            components: nooseComponents(interaction.user.id)
          });
        }

        if (selected === 'archive') {
          return interaction.update({
            embeds: [archiveEmbed()],
            components: backButton()
          });
        }
      }

      if (interaction.customId === 'power_select') {
        if (!hasPermission(interaction)) {
          return interaction.reply({
            embeds: [warningEmbed('لا تملك تصريح التحكم بالشبكة.')],
            flags: MessageFlags.Ephemeral
          });
        }

        const city = interaction.values[0];
        data.power[city] = !data.power[city];
        saveData();

        addArchive(
          'POWER NETWORK UPDATE',
          `تم تغيير حالة الطاقة في ${city}.`
        );

        return interaction.update({
          embeds: [powerEmbed()],
          components: powerComponents()
        });
      }

      if (interaction.customId === 'radio_select') {
        const mode = interaction.values[0];

        data.radio.mode = mode;
        data.radio.frequency =
          mode === 'PUBLIC' ? '148.25' :
          mode === 'MILITARY' ? '225.50' :
          '999.99';

        saveData();

        return interaction.update({
          embeds: [radioEmbed()],
          components: radioComponents()
        });
      }

      if (interaction.customId === 'collect_resource') {
        const resource = interaction.values[0];
        const key = `collect_${interaction.user.id}`;
        const remaining = getCooldown(key, COLLECT_COOLDOWN);

        if (remaining > 0) {
          return interaction.reply({
            content: `يمكنك جمع مورد جديد بعد ${formatTime(remaining)}.`,
            flags: MessageFlags.Ephemeral
          });
        }

        const inventory = getInventory(interaction.user.id);
        inventory[resource] += 1;

        setCooldown(key);
        saveData();

        return interaction.update({
          ...imagePayload(projectEmbed(interaction.user.id), 'rocket'),
          components: projectComponents(interaction.user.id)
        });
      }
    }

  } catch (error) {
    console.error('INTERACTION ERROR:', error);

    if (!interaction.replied && !interaction.deferred) {
      await interaction.reply({
        content: 'حدث خلل أثناء تنفيذ العملية.',
        flags: MessageFlags.Ephemeral
      }).catch(() => {});
    }
  }
});

// ========================================
// PERMANENT PANEL
// ========================================

async function ensurePermanentPanel() {
  try {
    const channel = await client.channels.fetch(CHANNEL_ID);

    if (!channel || !channel.isTextBased()) {
      console.log('Panel channel not found.');
      return;
    }

    let message = null;

    if (data.panelMessageId) {
      message = await channel.messages.fetch(data.panelMessageId).catch(() => null);
    }

    if (message) {
      await message.edit({
        ...imagePayload(mainPanelEmbed(), 'main'),
        components: panelComponents(),
        allowedMentions: { parse: [] }
      });
      return;
    }

    message = await channel.send({
      ...imagePayload(mainPanelEmbed(), 'main'),
      components: panelComponents(),
      allowedMentions: { parse: [] }
    });

    data.panelMessageId = message.id;
    saveData();

  } catch (error) {
    console.error('PANEL ERROR:', error);
  }
}

// ========================================
// BOT STARTUP
// ========================================

client.once('clientReady', async () => {
  console.log(`UNKNOWN PATH online as ${client.user.tag}`);

  try {
    const rest = new REST({ version: '10' }).setToken(TOKEN);

    await rest.put(
      Routes.applicationCommands(client.user.id),
      {
        body: commands.map(command => command.toJSON())
      }
    );

    console.log('UNKNOWN PATH commands registered.');
  } catch (error) {
    console.error('COMMAND REGISTRATION ERROR:', error);
  }

  await ensurePermanentPanel();
});

if (!TOKEN) {
  console.error('DISCORD_TOKEN is missing.');
} else {
  client.login(TOKEN).catch(error => {
    console.error('Discord login failed:', error);
  });
}
