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
  MessageFlags
} = require("discord.js");
const path = require("path");

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

const TOKEN = process.env.DISCORD_TOKEN;
const ALERT_CHANNEL_ID = process.env.ALERT_CHANNEL_ID || null;
const ACCESS_CODE = "8888";
const ASSETS_DIR = path.join(__dirname, "assets");

// 1: صورة القائمة مع الرمز | 2: صورة الكهرباء | 3: الراديو المخترق | 4: الصاروخ | 5: التحميل
const IMAGE_FILES = {
  banner: { file: "banner.jpg", name: "banner.jpg" },
  power: { file: "power.jpg", name: "power.jpg" },
  radio: { file: "radio.jpg", name: "radio.jpg" },
  rocket: { file: "rocket.jpg", name: "rocket.jpg" },
  loading: { file: "loading.jpg", name: "loading.jpg" }
};

function getAttachment(key) {
  const item = IMAGE_FILES[key];
  return new AttachmentBuilder(path.join(ASSETS_DIR, item.file), { name: item.name });
}

const powerState = {
  "لوس سانتوس": true,
  "ساندي شور": true,
  "بوليتو باي": true
};

const userProfiles = new Map();

function getProfile(userId) {
  if (!userProfiles.has(userId)) {
    userProfiles.set(userId, {
      unlocked: false,
      selectedCity: "لوس سانتوس",
      powerBusy: false,
      powerProgress: 0,
      radioChannel: "الموجة العامة",
      radioFreq: "148.25 MHz",
      lastRadioMessage: "لا توجد رسائل مبثوثة بعد.",
      rocketType: "بالستي مدمر",
      rocketDetonating: false,
      rocketDetonated: false,
      rocketRemainingSec: 300
    });
  }
  return userProfiles.get(userId);
}

function makeProgressBar(percent) {
  const safe = Math.max(0, Math.min(100, percent));
  const filled = Math.round(safe / 10);
  return `[${"■".repeat(filled)}${"□".repeat(10 - filled)}] ${safe}%`;
}

function formatPowerStatus() {
  return Object.entries(powerState)
    .map(([city, isOn]) => `${city}: ${isOn ? "مشتعلة" : "منقطعة"}`)
    .join("\n");
}

function buildLockEmbed() {
  return new EmbedBuilder()
    .setColor("#990000")
    .setTitle("UNKNOWN PATH • ACCESS TERMINAL")
    .setDescription(
      "النظام مقفل برمز أمني مكون من 4 أرقام.\n" +
      "اضغط على زر **إدخال الرمز** وأدخل الرمز السري لفتح القائمة."
    )
    .setImage(`attachment://${IMAGE_FILES.banner.name}`)
    .setFooter({ text: "ETTE • SECRET SYSTEM" });
}

function getLockComponents() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("open_code_modal_btn")
        .setLabel("إدخال الرمز")
        .setStyle(ButtonStyle.Danger)
    )
  ];
}

function buildMainMenuEmbed() {
  return new EmbedBuilder()
    .setColor("#990000")
    .setTitle("UNKNOWN PATH")
    .setDescription(
      "تم فتح النظام بنجاح.\n\n" +
      "اختر القسم الذي تريد استخدامه من القائمة."
    )
    .setImage(`attachment://${IMAGE_FILES.banner.name}`)
    .setFooter({ text: "ETTE • SECRET SYSTEM" });
}

function getMainMenuComponents() {
  const menu = new StringSelectMenuBuilder()
    .setCustomId("ette_menu")
    .setPlaceholder("اختر النظام")
    .addOptions(
      { label: "قطع كهرباء المدن", value: "power" },
      { label: "الصاروخ الباليستي", value: "rocket" },
      { label: "راديو الطوارئ", value: "radio" }
    );

  return [new ActionRowBuilder().addComponents(menu)];
}

function buildPowerEmbed(profile) {
  if (profile.powerBusy) {
    return new EmbedBuilder()
      .setColor("#990000")
      .setTitle("جاري فصل شبكة الكهرباء...")
      .setDescription(
        `المدينة المستهدفة: **${profile.selectedCity}**\n` +
        `التقدم: ${makeProgressBar(profile.powerProgress)}\n` +
        `المدة الإجمالية للعملية: 20 ثانية`
      )
      .setImage(`attachment://${IMAGE_FILES.loading.name}`)
      .setFooter({ text: "UNKNOWN PATH • POWER OVERRIDE" });
  }

  return new EmbedBuilder()
    .setColor("#990000")
    .setTitle("إدارة شبكة الكهرباء")
    .setDescription(
      `المدينة المحددة حالياً: **${profile.selectedCity}**\n\n` +
      `حالة المدن:\n${formatPowerStatus()}`
    )
    .setImage(`attachment://${IMAGE_FILES.power.name}`)
    .setFooter({ text: "UNKNOWN PATH • ETTE" });
}

function getPowerComponents(profile) {
  const citySelect = new StringSelectMenuBuilder()
    .setCustomId("power_city_select")
    .setPlaceholder("اختر المدينة للتحكم بالكهرباء")
    .setDisabled(profile.powerBusy)
    .addOptions(
      {
        label: "لوس سانتوس",
        value: "لوس سانتوس",
        default: profile.selectedCity === "لوس سانتوس"
      },
      {
        label: "ساندي شور",
        value: "ساندي شور",
        default: profile.selectedCity === "ساندي شور"
      },
      {
        label: "بوليتو باي",
        value: "بوليتو باي",
        default: profile.selectedCity === "بوليتو باي"
      }
    );

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("power_off_btn")
      .setLabel("إطفاء الكهرباء")
      .setStyle(ButtonStyle.Danger)
      .setDisabled(profile.powerBusy),
    new ButtonBuilder()
      .setCustomId("power_on_btn")
      .setLabel("تشغيل الكهرباء")
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(profile.powerBusy)
  );

  return [new ActionRowBuilder().addComponents(citySelect), buttons];
}

function formatSeconds(sec) {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

function buildRocketEmbed(profile) {
  let stateLine = "الحالة: **جاهز للإطلاق**";
  if (profile.rocketDetonating) {
    stateLine =
      `الحالة: **جاري العدّ التنازلي للتفجير**\n` +
      `الوقت المتبقي: **${formatSeconds(profile.rocketRemainingSec)}** (5 دقائق)`;
  } else if (profile.rocketDetonated) {
    stateLine = "الحالة: **تم التفجير**";
  }

  return new EmbedBuilder()
    .setColor("#990000")
    .setTitle("منظومة الصاروخ • 8-8-8-8")
    .setDescription(
      `الاسم: **8-8-8-8**\n` +
      `النوع الحالي: **${profile.rocketType}**\n` +
      `${stateLine}`
    )
    .setImage(
      `attachment://${
        profile.rocketDetonating
          ? IMAGE_FILES.loading.name
          : IMAGE_FILES.rocket.name
      }`
    )
    .setFooter({ text: "UNKNOWN PATH • MISSILE CONTROL" });
}

function getRocketComponents(profile) {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("rocket_toggle_type_btn")
        .setLabel("تغيير نوع الصاروخ")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(profile.rocketDetonating),
      new ButtonBuilder()
        .setCustomId("rocket_detonate_btn")
        .setLabel("تفجير")
        .setStyle(ButtonStyle.Danger)
        .setDisabled(profile.rocketDetonating)
    )
  ];
}

function buildRadioEmbed(profile) {
  return new EmbedBuilder()
    .setColor("#990000")
    .setTitle("راديو الطوارئ والتحكم بالموجات")
    .setDescription(
      `الموجة المحددة: **${profile.radioChannel}**\n` +
      `التردد النشط: **${profile.radioFreq}**\n` +
      `حالة الجهاز: مخترق / جاهز\n` +
      `آخر بث: ${profile.lastRadioMessage}`
    )
    .setImage(`attachment://${IMAGE_FILES.radio.name}`)
    .setFooter({ text: "UNKNOWN PATH • ETTE" });
}

function getRadioComponents(profile) {
  const channelSelect = new StringSelectMenuBuilder()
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

  const broadcastRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("radio_transmit_btn")
      .setLabel("بث رسالة وتعديل التردد")
      .setStyle(ButtonStyle.Danger)
  );

  return [new ActionRowBuilder().addComponents(channelSelect), broadcastRow];
}

async function sendCitizenAlert(interaction, profile) {
  const alertEmbed = new EmbedBuilder()
    .setColor("#990000")
    .setTitle("🚨 SOS • إنذار طوارئ عام للمواطنين")
    .setDescription(
      `تم تفعيل بروتوكول الصاروخ (**${profile.rocketType}**).\n\n` +
      `**لديكم 5 دقائق للهروب من المدينة أو التوجه نحو البحار لتخفيف الضرر الذي سوف يأتي.**\n` +
      `يرجى إخلاء المناطق المأهولة فوراً.`
    )
    .setImage(`attachment://${IMAGE_FILES.rocket.name}`)
    .setFooter({ text: "EMERGENCY BROADCAST • SOS" });

  try {
    if (ALERT_CHANNEL_ID) {
      const targetChannel = await client.channels.fetch(ALERT_CHANNEL_ID);
      if (targetChannel && targetChannel.isTextBased()) {
        await targetChannel.send({
          content: "@everyone **SOS**",
          embeds: [alertEmbed],
          files: [getAttachment("rocket")]
        });
        return;
      }
    }

    if (interaction.channel && interaction.channel.isTextBased()) {
      await interaction.channel.send({
        content: "@everyone **SOS**",
        embeds: [alertEmbed],
        files: [getAttachment("rocket")]
      });
    }
  } catch (_) {}
}

const command = new SlashCommandBuilder()
  .setName("ette")
  .setDescription("فتح نظام الطريق المجهول");

client.once("clientReady", async () => {
  console.log(`Online: ${client.user.tag}`);

  const rest = new REST({ version: "10" }).setToken(TOKEN);

  await rest.put(
    Routes.applicationCommands(client.user.id),
    { body: [command.toJSON()] }
  );

  console.log("ETTE is ready");
});

client.on("interactionCreate", async interaction => {
  if (interaction.isChatInputCommand()) {
    if (interaction.commandName !== "ette") return;

    const profile = getProfile(interaction.user.id);

    if (!profile.unlocked) {
      await interaction.reply({
        embeds: [buildLockEmbed()],
        files: [getAttachment("banner")],
        components: getLockComponents(),
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    await interaction.reply({
      embeds: [buildMainMenuEmbed()],
      files: [getAttachment("banner")],
      components: getMainMenuComponents(),
      flags: MessageFlags.Ephemeral
    });
    return;
  }

  if (interaction.isButton()) {
    const profile = getProfile(interaction.user.id);

    if (interaction.customId === "open_code_modal_btn") {
      const modal = new ModalBuilder()
        .setCustomId("access_code_modal")
        .setTitle("إدخال رمز الدخول (4 أرقام)");

      const codeInput = new TextInputBuilder()
        .setCustomId("access_code_input")
        .setLabel("أدخل الرمز المكون من 4 أرقام")
        .setStyle(TextInputStyle.Short)
        .setMinLength(4)
        .setMaxLength(4)
        .setPlaceholder("8888")
        .setRequired(true);

      modal.addComponents(new ActionRowBuilder().addComponents(codeInput));
      await interaction.showModal(modal);
      return;
    }

    if (!profile.unlocked) {
      await interaction.reply({
        content: "يجب إدخال الرمز الصحيح أولاً لفتح النظام.",
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (interaction.customId === "power_off_btn") {
      if (profile.powerBusy) return;

      profile.powerBusy = true;
      profile.powerProgress = 0;

      await interaction.update({
        embeds: [buildPowerEmbed(profile)],
        files: [getAttachment("loading")],
        components: getPowerComponents(profile)
      });

      const totalDurationMs = 20000; // 20 ثانية
      const steps = 10;
      const stepMs = totalDurationMs / steps;
      let current = 0;

      const timer = setInterval(async () => {
        current += 1;
        profile.powerProgress = Math.min(100, current * 10);

        if (current < steps) {
          try {
            await interaction.editReply({
              embeds: [buildPowerEmbed(profile)],
              files: [getAttachment("loading")],
              components: getPowerComponents(profile)
            });
          } catch (_) {
            clearInterval(timer);
          }
        } else {
          clearInterval(timer);
          powerState[profile.selectedCity] = false;
          profile.powerBusy = false;
          profile.powerProgress = 100;

          try {
            await interaction.editReply({
              embeds: [buildPowerEmbed(profile)],
              files: [getAttachment("power")],
              components: getPowerComponents(profile)
            });
          } catch (_) {}
        }
      }, stepMs);

      return;
    }

    if (interaction.customId === "power_on_btn") {
      if (profile.powerBusy) return;
      powerState[profile.selectedCity] = true;

      await interaction.update({
        embeds: [buildPowerEmbed(profile)],
        files: [getAttachment("power")],
        components: getPowerComponents(profile)
      });
      return;
    }

    if (interaction.customId === "rocket_toggle_type_btn") {
      if (profile.rocketDetonating) return;

      profile.rocketType =
        profile.rocketType === "بالستي مدمر" ? "بيولوجي" : "بالستي مدمر";
      profile.rocketDetonated = false;

      await interaction.update({
        embeds: [buildRocketEmbed(profile)],
        files: [getAttachment("rocket")],
        components: getRocketComponents(profile)
      });
      return;
    }

    if (interaction.customId === "rocket_detonate_btn") {
      if (profile.rocketDetonating) return;

      profile.rocketDetonating = true;
      profile.rocketDetonated = false;
      profile.rocketRemainingSec = 300; // 5 دقائق

      await interaction.update({
        embeds: [buildRocketEmbed(profile)],
        files: [getAttachment("loading")],
        components: getRocketComponents(profile)
      });

      await sendCitizenAlert(interaction, profile);

      const countdownTimer = setInterval(async () => {
        profile.rocketRemainingSec -= 15;

        if (profile.rocketRemainingSec > 0) {
          try {
            await interaction.editReply({
              embeds: [buildRocketEmbed(profile)],
              files: [getAttachment("loading")],
              components: getRocketComponents(profile)
            });
          } catch (_) {
            clearInterval(countdownTimer);
          }
        } else {
          clearInterval(countdownTimer);
          profile.rocketDetonating = false;
          profile.rocketDetonated = true;
          profile.rocketRemainingSec = 0;

          try {
            await interaction.editReply({
              embeds: [buildRocketEmbed(profile)],
              files: [getAttachment("rocket")],
              components: getRocketComponents(profile)
            });
          } catch (_) {}
        }
      }, 15000);

      return;
    }

    if (interaction.customId === "radio_transmit_btn") {
      const modal = new ModalBuilder()
        .setCustomId("radio_transmit_modal")
        .setTitle(`بث على ${profile.radioChannel}`);

      const freqInput = new TextInputBuilder()
        .setCustomId("radio_freq_input")
        .setLabel("التردد (مثال: 162.40 MHz)")
        .setStyle(TextInputStyle.Short)
        .setValue(profile.radioFreq)
        .setRequired(true);

      const msgInput = new TextInputBuilder()
        .setCustomId("radio_msg_input")
        .setLabel("نص البث أو البلاغ")
        .setStyle(TextInputStyle.Paragraph)
        .setPlaceholder("اكتب الرسالة الموجهة للموجة المحددة...")
        .setRequired(true);

      modal.addComponents(
        new ActionRowBuilder().addComponents(freqInput),
        new ActionRowBuilder().addComponents(msgInput)
      );

      await interaction.showModal(modal);
      return;
    }
  }

  if (interaction.isStringSelectMenu()) {
    const profile = getProfile(interaction.user.id);

    if (!profile.unlocked) {
      await interaction.reply({
        content: "يجب إدخال الرمز الصحيح أولاً لفتح النظام.",
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (interaction.customId === "ette_menu") {
      const selectedValue = interaction.values[0];

      if (selectedValue === "power") {
        await interaction.reply({
          embeds: [buildPowerEmbed(profile)],
          files: [getAttachment(profile.powerBusy ? "loading" : "power")],
          components: getPowerComponents(profile),
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      if (selectedValue === "rocket") {
        await interaction.reply({
          embeds: [buildRocketEmbed(profile)],
          files: [getAttachment(profile.rocketDetonating ? "loading" : "rocket")],
          components: getRocketComponents(profile),
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      if (selectedValue === "radio") {
        await interaction.reply({
          embeds: [buildRadioEmbed(profile)],
          files: [getAttachment("radio")],
          components: getRadioComponents(profile),
          flags: MessageFlags.Ephemeral
        });
        return;
      }
    }

    if (interaction.customId === "power_city_select") {
      if (profile.powerBusy) return;
      profile.selectedCity = interaction.values[0];

      await interaction.update({
        embeds: [buildPowerEmbed(profile)],
        files: [getAttachment("power")],
        components: getPowerComponents(profile)
      });
      return;
    }

    if (interaction.customId === "radio_channel_select") {
      const chosenChannel = interaction.values[0];
      profile.radioChannel = chosenChannel;

      if (chosenChannel === "الموجة العسكرية") {
        profile.radioFreq = "162.40 MHz";
      } else if (chosenChannel === "موجة الطوارئ المشفرة") {
        profile.radioFreq = "433.925 MHz";
      } else {
        profile.radioFreq = "148.25 MHz";
      }

      await interaction.update({
        embeds: [buildRadioEmbed(profile)],
        files: [getAttachment("radio")],
        components: getRadioComponents(profile)
      });
      return;
    }
  }

  if (interaction.isModalSubmit()) {
    const profile = getProfile(interaction.user.id);

    if (interaction.customId === "access_code_modal") {
      const enteredCode = interaction.fields.getTextInputValue("access_code_input").trim();

      if (enteredCode !== ACCESS_CODE) {
        await interaction.reply({
          content: "الرمز غير صحيح. حاول مرة أخرى.",
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      profile.unlocked = true;

      await interaction.update({
        embeds: [buildMainMenuEmbed()],
        files: [getAttachment("banner")],
        components: getMainMenuComponents()
      });
      return;
    }

    if (interaction.customId === "radio_transmit_modal") {
      const freq = interaction.fields.getTextInputValue("radio_freq_input").trim();
      const msg = interaction.fields.getTextInputValue("radio_msg_input").trim();

      profile.radioFreq = freq || profile.radioFreq;
      profile.lastRadioMessage = `[${profile.radioChannel} | ${profile.radioFreq}]: ${msg}`;

      await interaction.update({
        embeds: [buildRadioEmbed(profile)],
        files: [getAttachment("radio")],
        components: getRadioComponents(profile)
      });
      return;
    }
  }
});

if (!TOKEN) {
  console.log("DISCORD_TOKEN is missing");
} else {
  client.login(TOKEN);
}
