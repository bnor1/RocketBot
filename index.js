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
  AttachmentBuilder,
  MessageFlags,
  PermissionFlagsBits
} = require("discord.js");
const path = require("path");

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages]
});

const TOKEN = process.env.DISCORD_TOKEN;
const NOOSE_ROLE_ID = process.env.NOOSE_ROLE_ID || "";
const ACCESS_CODE = process.env.ACCESS_CODE || "8.8.8.8";
const GLOBAL_ALERT_COOLDOWN_MS = 5 * 60 * 1000;

const IMAGE_PATHS = {
  keypad: path.join(__dirname, "assets", "keypad.jpg"),
  power: path.join(__dirname, "assets", "warning.jpg"),
  radio: path.join(__dirname, "assets", "terminal.jpg"),
  rocket: path.join(__dirname, "assets", "rocket.jpg")
};

const powerState = {
  "لوس سانتوس": true,
  "ساندي شور": true,
  "بوليتو باي": true
};

const profiles = new Map();
const lastGlobalAlert = new Map();
let operationNumber = 1000;

function getProfile(userId) {
  if (!profiles.has(userId)) {
    profiles.set(userId, {
      selectedCity: "لوس سانتوس",
      radioChannel: "الموجة العامة",
      radioFreq: "148.25 MHz",
      lastRadioMessage: "لا توجد رسائل مبثوثة بعد.",
      missileType: "بالستي",
      pendingAction: null
    });
  }
  return profiles.get(userId);
}

function imageFile(key) {
  const names = {
    keypad: "keypad.jpg",
    power: "warning.jpg",
    radio: "terminal.jpg",
    rocket: "rocket.jpg"
  };
  return new AttachmentBuilder(IMAGE_PATHS[key], { name: names[key] });
}

function footer(embed) {
  return embed.setFooter({ text: "UNKNOWN PATH • NOOSE SOS" });
}

function canOperate(interaction) {
  if (!interaction.inGuild() || !interaction.guild || !interaction.member) return false;

  const isOwner = interaction.guild.ownerId === interaction.user.id;

  const hasManagerPermission =
    interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) ||
    interaction.memberPermissions?.has(PermissionFlagsBits.Administrator);

  return isOwner || hasManagerPermission;
}
  const memberRoles = interaction.member.roles;
  const hasNooseRole = NOOSE_ROLE_ID && (
    memberRoles?.cache?.has(NOOSE_ROLE_ID) ||
    (Array.isArray(memberRoles) && memberRoles.includes(NOOSE_ROLE_ID))
  );

  return Boolean(isOwner || hasManagerPermission || hasNooseRole);
}

function lockedEmbed() {
  return footer(
    new EmbedBuilder()
      .setColor("#30363d")
      .setTitle("UNKNOWN PATH // SECURE ACCESS")
      .setDescription(
        "تم قفل واجهة التحكم.\n" +
        "اضغط على زر الدخول وأدخل رمز الوصول لفتح المنظومة."
      )
      .setImage("attachment://keypad.jpg")
  );
}

function mainMenuEmbed() {
  return footer(
    new EmbedBuilder()
      .setColor("#990000")
      .setTitle("UNKNOWN PATH")
      .setDescription(
        "تم التحقق من الهوية بنجاح.\n" +
        "تم فتح منظومة NOOSE SOS.\n\n" +
        "اختر القسم المطلوب من القائمة."
      )
      .setImage("attachment://warning.jpg")
  );
}

function mainMenuComponents() {
  const menu = new StringSelectMenuBuilder()
    .setCustomId("noose_main_menu")
    .setPlaceholder("اختر نظام التحكم")
    .addOptions(
      { label: "إدارة شبكة الكهرباء", value: "power", description: "حالة كهرباء المدن والتحكم بها" },
      { label: "راديو الطوارئ", value: "radio", description: "الموجات والبلاغات المشفرة" },
      { label: "NOOSE SOS", value: "noose", description: "مركز محاكاة الإنذار والعمليات" }
    );

  return [new ActionRowBuilder().addComponents(menu)];
}

function powerEmbed(profile) {
  const states = Object.entries(powerState)
    .map(([city, enabled]) => `${enabled ? "🟢" : "🔴"} ${city}: ${enabled ? "متصلة" : "منقطعة"}`)
    .join("\n");

  return footer(
    new EmbedBuilder()
      .setColor("#990000")
      .setTitle("إدارة شبكة الكهرباء")
      .setDescription(
        `المدينة المحددة: **${profile.selectedCity}**\n\n` +
        `**حالة الشبكة:**\n${states}`
      )
      .setImage("attachment://warning.jpg")
  );
}

function powerComponents(profile) {
  const select = new StringSelectMenuBuilder()
    .setCustomId("power_city_select")
    .setPlaceholder("اختر المدينة")
    .addOptions(
      ...Object.keys(powerState).map(city => ({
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
      .setLabel("القائمة الرئيسية")
      .setStyle(ButtonStyle.Secondary)
  );

  return [new ActionRowBuilder().addComponents(select), buttons];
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
      .setImage("attachment://terminal.jpg")
  );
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

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("radio_transmit_btn")
      .setLabel("إرسال بلاغ")
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId("back_to_menu")
      .setLabel("القائمة الرئيسية")
      .setStyle(ButtonStyle.Secondary)
  );

  return [new ActionRowBuilder().addComponents(select), buttons];
}

function rocketEmbed(profile, status = "المنظومة جاهزة بانتظار اختيار العملية") {
  return footer(
    new EmbedBuilder()
      .setColor("#990000")
      .setTitle("NOOSE SOS // OPERATIONS CENTER")
      .setDescription(
        "**نظام محاكاة عمليات خيالية داخل السيرفر فقط**\n\n" +
        `**نوع المحاكاة المحدد:** ${profile.missileType}\n` +
        `**حالة المنظومة:** ${status}\n\n` +
        "اختر نوع المحاكاة، ثم حدد الإجراء. لن يتم إرسال تنبيه عام إلا بعد التأكيد."
      )
      .setImage("attachment://rocket.jpg")
  );
}

function rocketComponents(profile, confirming = false) {
  if (confirming) {
    return [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("noose_confirm_global")
          .setLabel("تأكيد وإرسال التنبيه العام")
          .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
          .setCustomId("noose_cancel_global")
          .setLabel("إلغاء")
          .setStyle(ButtonStyle.Secondary)
      )
    ];
  }

  const typeSelect = new StringSelectMenuBuilder()
    .setCustomId("noose_type_select")
    .setPlaceholder("اختر نوع المحاكاة")
    .addOptions(
      {
        label: "بيولوجي (خيالي)",
        value: "بيولوجي",
        description: "سيناريو إنذار بيولوجي خيالي داخل RP",
        default: profile.missileType === "بيولوجي"
      },
      {
        label: "بالستي (خيالي)",
        value: "بالستي",
        description: "سيناريو إنذار بالستي خيالي داخل RP",
        default: profile.missileType === "بالستي"
      }
    );

  const actions = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("noose_launch_btn")
      .setLabel("إطلاق محاكاة")
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId("noose_detonate_btn")
      .setLabel("تفجير محاكاة")
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId("back_to_menu")
      .setLabel("القائمة الرئيسية")
      .setStyle(ButtonStyle.Secondary)
  );

  return [new ActionRowBuilder().addComponents(typeSelect), actions];
}

function accessModal() {
  const modal = new ModalBuilder()
    .setCustomId("access_code_modal")
    .setTitle("UNKNOWN PATH // ACCESS");

  const codeInput = new TextInputBuilder()
    .setCustomId("access_code_input")
    .setLabel("أدخل رمز الوصول")
    .setPlaceholder("8.8.8.8")
    .setStyle(TextInputStyle.Short)
    .setMinLength(7)
    .setMaxLength(7)
    .setRequired(true);

  modal.addComponents(new ActionRowBuilder().addComponents(codeInput));
  return modal;
}

function radioModal(profile) {
  const modal = new ModalBuilder()
    .setCustomId("radio_transmit_modal")
    .setTitle(`بث على ${profile.radioChannel}`);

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
    .setPlaceholder("اكتب البلاغ الموجه للموجة المحددة...")
    .setRequired(true);

  modal.addComponents(
    new ActionRowBuilder().addComponents(freq),
    new ActionRowBuilder().addComponents(message)
  );
  return modal;
}

const command = new SlashCommandBuilder()
  .setName("ette")
  .setDescription("فتح بوابة UNKNOWN PATH السرية");

client.once("clientReady", async () => {
  console.log(`Online: ${client.user.tag}`);
  const rest = new REST({ version: "10" }).setToken(TOKEN);

  await rest.put(
    Routes.applicationCommands(client.user.id),
    { body: [command.toJSON()] }
  );

  console.log("UNKNOWN PATH • NOOSE SOS is ready");
});

client.on("interactionCreate", async interaction => {
  try {
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName !== "ette") return;

      await interaction.reply({
        embeds: [lockedEmbed()],
        components: [
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId("open_access_modal")
              .setLabel("إدخال رمز الوصول")
              .setStyle(ButtonStyle.Danger)
          )
        ],
        files: [imageFile("keypad")],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (interaction.isButton()) {
      const profile = getProfile(interaction.user.id);

      if (interaction.customId === "open_access_modal") {
        await interaction.showModal(accessModal());
        return;
      }

      if (interaction.customId === "back_to_menu") {
        await interaction.update({
          embeds: [mainMenuEmbed()],
          components: mainMenuComponents(),
          files: [imageFile("power")]
        });
        return;
      }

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

        powerState[profile.selectedCity] =
          interaction.customId === "power_on_btn";

        await interaction.update({
          embeds: [powerEmbed(profile)],
          components: powerComponents(profile)
        });
        return;
      }

      if (interaction.customId === "radio_transmit_btn") {
        await interaction.showModal(radioModal(profile));
        return;
      }

      if (
        interaction.customId === "noose_launch_btn" ||
        interaction.customId === "noose_detonate_btn"
      ) {
        if (!canOperate(interaction)) {
          await interaction.reply({
            content: "ليس لديك تصريح لتنفيذ عمليات NOOSE SOS.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        const action =
          interaction.customId === "noose_launch_btn"
            ? "إطلاق محاكاة"
            : "تفجير محاكاة";

        profile.pendingAction = action;

        await interaction.update({
          embeds: [
            rocketEmbed(
              profile,
              `بانتظار تأكيد: ${action}`
            )
          ],
          components: rocketComponents(profile, true)
        });
        return;
      }

      if (interaction.customId === "noose_cancel_global") {
        profile.pendingAction = null;
        await interaction.update({
          embeds: [rocketEmbed(profile, "تم إلغاء العملية")],
          components: rocketComponents(profile)
        });
        return;
      }

      if (interaction.customId === "noose_confirm_global") {
        if (!canOperate(interaction)) {
          await interaction.reply({
            content: "ليس لديك تصريح لتنفيذ عمليات NOOSE SOS.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        if (!profile.pendingAction) {
          await interaction.reply({
            content: "لا توجد عملية معلقة للتأكيد.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        const now = Date.now();
        const previous = lastGlobalAlert.get(interaction.guildId) || 0;
        const remaining = GLOBAL_ALERT_COOLDOWN_MS - (now - previous);

        if (remaining > 0) {
          await interaction.reply({
            content: `نظام الحماية مفعل. انتظر ${Math.ceil(remaining / 1000)} ثانية قبل إرسال تنبيه عام آخر.`,
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        const action = profile.pendingAction;
        const currentOperation = ++operationNumber;
        const alertEmbed = new EmbedBuilder()
          .setColor("#cc0000")
          .setTitle("🚨 NOOSE SOS // تنبيه طوارئ عام")
          .setDescription(
            "**هذا إعلان محاكاة RP داخل السيرفر فقط.**\n\n" +
            `**رقم العملية:** #${currentOperation}\n` +
            `**الإجراء:** ${action}\n` +
            `**النوع:** ${profile.missileType}\n` +
            `**الحالة:** تم تفعيل إنذار المحاكاة\n` +
            `**المصدر:** NOOSE SOS`
          )
          .setFooter({ text: "UNKNOWN PATH • RP SIMULATION" })
          .setTimestamp();

        const targetChannel =
          interaction.guild.systemChannel ||
          interaction.channel;

        if (!targetChannel || !targetChannel.isTextBased()) {
          await interaction.reply({
            content: "تعذر العثور على قناة نصية لإرسال التنبيه.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        await targetChannel.send({
          content: "@everyone",
          embeds: [alertEmbed],
          allowedMentions: { parse: ["everyone"] }
        });

        lastGlobalAlert.set(interaction.guildId, now);
        profile.pendingAction = null;

        await interaction.update({
          embeds: [
            rocketEmbed(
              profile,
              `تم إرسال تنبيه العملية #${currentOperation} إلى السيرفر`
            )
          ],
          components: rocketComponents(profile)
        });
        return;
      }
    }

    if (interaction.isStringSelectMenu()) {
      const profile = getProfile(interaction.user.id);

      if (interaction.customId === "noose_main_menu") {
        const selected = interaction.values[0];

        if (selected === "power") {
          await interaction.update({
            embeds: [powerEmbed(profile)],
            components: powerComponents(profile),
            files: [imageFile("power")]
          });
          return;
        }

        if (selected === "radio") {
          await interaction.update({
            embeds: [radioEmbed(profile)],
            components: radioComponents(profile),
            files: [imageFile("radio")]
          });
          return;
        }

        if (selected === "noose") {
          await interaction.update({
            embeds: [rocketEmbed(profile)],
            components: rocketComponents(profile),
            files: [imageFile("rocket")]
          });
          return;
        }
      }

      if (interaction.customId === "power_city_select") {
        profile.selectedCity = interaction.values[0];
        await interaction.update({
          embeds: [powerEmbed(profile)],
          components: powerComponents(profile)
        });
        return;
      }

      if (interaction.customId === "radio_channel_select") {
        profile.radioChannel = interaction.values[0];

        if (profile.radioChannel === "الموجة العسكرية") {
          profile.radioFreq = "162.40 MHz";
        } else if (profile.radioChannel === "موجة الطوارئ المشفرة") {
          profile.radioFreq = "433.925 MHz";
        } else {
          profile.radioFreq = "148.25 MHz";
        }

        await interaction.update({
          embeds: [radioEmbed(profile)],
          components: radioComponents(profile)
        });
        return;
      }

      if (interaction.customId === "noose_type_select") {
        profile.missileType = interaction.values[0];
        await interaction.update({
          embeds: [rocketEmbed(profile)],
          components: rocketComponents(profile)
        });
        return;
      }
    }

    if (interaction.isModalSubmit()) {
      if (interaction.customId === "access_code_modal") {
        const entered = interaction.fields
          .getTextInputValue("access_code_input")
          .trim();

        if (entered !== ACCESS_CODE) {
          await interaction.reply({
            content: "رمز الوصول غير صحيح. تم رفض الدخول.",
            flags: MessageFlags.Ephemeral
          });
          return;
        }

        await interaction.reply({
          embeds: [mainMenuEmbed()],
          components: mainMenuComponents(),
          files: [imageFile("power")],
          flags: MessageFlags.Ephemeral
        });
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

        await interaction.reply({
          embeds: [radioEmbed(profile)],
          components: radioComponents(profile),
          files: [imageFile("radio")],
          flags: MessageFlags.Ephemeral
        });
        return;
      }
    }
  } catch (error) {
    console.error("Interaction error:", error);

    const message = {
      content: "حدث خطأ أثناء تنفيذ الطلب. راجع سجل الاستضافة لمعرفة التفاصيل.",
      flags: MessageFlags.Ephemeral
    };

    if (interaction.deferred || interaction.replied) {
      await interaction.followUp(message).catch(() => {});
    } else {
      await interaction.reply(message).catch(() => {});
    }
  }
});

if (!TOKEN) {
  console.error("DISCORD_TOKEN is missing. Add it to your hosting environment variables.");
} else {
  client.login(TOKEN).catch(error => {
    console.error("Discord login failed:", error);
  });
}
