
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
const ASSETS_DIR = path.join(__dirname, "assets");

const IMAGES = {
  banner: { file: "banner.jpg", name: "banner.jpg" },
  hack: { file: "hack.jpg", name: "hack.jpg" },
  levels: { file: "levels.jpg", name: "levels.jpg" },
  power: { file: "power.jpg", name: "power.jpg" },
  rocket: { file: "rocket.jpg", name: "rocket.jpg" },
  radio: { file: "radio.jpg", name: "radio.jpg" },
  inventory: { file: "inventory.jpg", name: "inventory.jpg" },
  missions: { file: "missions.jpg", name: "missions.jpg" }
};

function createImageAttachment(imgKey) {
  const item = IMAGES[imgKey];
  return new AttachmentBuilder(path.join(ASSETS_DIR, item.file), {
    name: item.name
  });
}

// حالة الأنظمة في الذاكرة
const powerState = {
  "لوس سانتوس": true,
  "ساندي شور": true,
  "بوليتو باي": true
};

const userProfiles = new Map();

function getProfile(userId) {
  if (!userProfiles.has(userId)) {
    userProfiles.set(userId, {
      level: 1,
      xp: 0,
      selectedCity: "لوس سانتوس",
      radioChannel: "الموجة العامة",
      radioFreq: "148.25 MHz",
      lastRadioMessage: "لا توجد رسائل مبثوثة بعد.",
      inventory: {
        alloys: 0,
        fuel: 0,
        circuits: 0
      },
      rocketBuilding: false,
      rocketReady: false,
      rocketProgress: 0,
      rocketRemainingSec: 0
    });
  }
  return userProfiles.get(userId);
}

const ROCKET_REQUIREMENTS = {
  alloys: 5,
  fuel: 4,
  circuits: 3,
  buildDurationSec: 30
};

function formatPowerStatus() {
  return Object.entries(powerState)
    .map(([city, isOn]) => `${city}: ${isOn ? "مشتعلة" : "منقطعة"}`)
    .join("\n");
}

function buildPowerEmbed(profile) {
  return new EmbedBuilder()
    .setColor("#990000")
    .setTitle("إدارة شبكة الكهرباء")
    .setDescription(
      `المدينة المحددة حالياً: ${profile.selectedCity}\n\n` +
      `حالة المدن:\n${formatPowerStatus()}`
    )
    .setImage(`attachment://${IMAGES.power.name}`)
    .setFooter({ text: "UNKNOWN PATH • ETTE" });
}

function getPowerComponents(profile) {
  const citySelect = new StringSelectMenuBuilder()
    .setCustomId("power_city_select")
    .setPlaceholder("اختر المدينة للتحكم بالكهرباء")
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
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId("power_on_btn")
      .setLabel("تشغيل الكهرباء")
      .setStyle(ButtonStyle.Secondary)
  );

  return [new ActionRowBuilder().addComponents(citySelect), buttons];
}

function buildRocketEmbed(profile) {
  const { alloys, fuel, circuits } = profile.inventory;
  const reqText =
    `المتطلبات المطلوبة للتصنيع:\n` +
    `سبائك معززة: ${alloys} / ${ROCKET_REQUIREMENTS.alloys}\n` +
    `وقود صاروخي: ${fuel} / ${ROCKET_REQUIREMENTS.fuel}\n` +
    `شرائح تحكم: ${circuits} / ${ROCKET_REQUIREMENTS.circuits}`;

  let statusText = "الحالة: بانتظار بدء التصنيع";
  if (profile.rocketBuilding) {
    const filled = Math.min(10, Math.floor(profile.rocketProgress / 10));
    const bar = `[${"■".repeat(filled)}${"□".repeat(10 - filled)}] ${profile.rocketProgress}%`;
    statusText =
      `الحالة: جاري تحميل وتجميع الصاروخ\n` +
      `التقدم: ${bar}\n` +
      `الوقت المتبقي: ${profile.rocketRemainingSec} ثانية`;
  } else if (profile.rocketReady) {
    statusText = "الحالة: مكتمل وجاهز لمرحلة الإطلاق";
  }

  return new EmbedBuilder()
    .setColor("#990000")
    .setTitle("منظومة تصنيع الصاروخ الباليستي")
    .setDescription(
      `نظام تصنيع خيالي يعتمد على موارد اللعبة ووقت تحميل فعلي.\n\n` +
      `${reqText}\n\n` +
      `${statusText}`
    )
    .setImage(`attachment://${IMAGES.rocket.name}`)
    .setFooter({ text: "UNKNOWN PATH • ETTE" });
}

function getRocketComponents(profile) {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("rocket_start_btn")
        .setLabel("بدء تحميل الصاروخ")
        .setStyle(ButtonStyle.Danger)
        .setDisabled(profile.rocketBuilding),
      new ButtonBuilder()
        .setCustomId("rocket_supply_btn")
        .setLabel("تزويد المتطلبات الفورية")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(profile.rocketBuilding),
      new ButtonBuilder()
        .setCustomId("rocket_reset_btn")
        .setLabel("إعادة ضبط المنظومة")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(profile.rocketBuilding)
    )
  ];
}

function buildRadioEmbed(profile) {
  return new EmbedBuilder()
    .setColor("#990000")
    .setTitle("راديو الطوارئ والتحكم بالموجات")
    .setDescription(
      `الموجة المحددة: ${profile.radioChannel}\n` +
      `التردد النشط: ${profile.radioFreq}\n` +
      `حالة الجهاز: جاهز\n` +
      `آخر بث: ${profile.lastRadioMessage}`
    )
    .setImage(`attachment://${IMAGES.radio.name}`)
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

function getTotalInventoryCount(profile) {
  return (
    profile.inventory.alloys +
    profile.inventory.fuel +
    profile.inventory.circuits
  );
}

const command = new SlashCommandBuilder()
  .setName("ette")
  .setDescription("فتح قائمة الطريق المجهول");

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

    const bannerAttachment = createImageAttachment("banner");

    const embed = new EmbedBuilder()
      .setColor("#990000")
      .setTitle("UNKNOWN PATH")
      .setDescription(
        "مرحباً بك في الطريق المجهول\n\n" +
        "اختر النظام الذي تريد استخدامه من القائمة."
      )
      .setImage(`attachment://${IMAGES.banner.name}`)
      .setFooter({ text: "ETTE • SECRET SYSTEM" });

    const menu = new StringSelectMenuBuilder()
      .setCustomId("ette_menu")
      .setPlaceholder("اختر النظام")
      .addOptions(
        { label: "نظام الهاك", value: "hack" },
        { label: "نظام اللفلات", value: "levels" },
        { label: "قطع كهرباء المدن", value: "power" },
        { label: "الصاروخ الباليستي الخيالي", value: "rocket" },
        { label: "راديو الطوارئ", value: "radio" },
        { label: "المخزون", value: "inventory" },
        { label: "المهام السرية", value: "missions" }
      );

    const row = new ActionRowBuilder().addComponents(menu);

    await interaction.reply({
      embeds: [embed],
      files: [bannerAttachment],
      components: [row]
    });
    return;
  }

  if (interaction.isStringSelectMenu()) {
    const profile = getProfile(interaction.user.id);

    if (interaction.customId === "ette_menu") {
      const selectedValue = interaction.values[0];

      if (selectedValue === "power") {
        await interaction.reply({
          embeds: [buildPowerEmbed(profile)],
          files: [createImageAttachment("power")],
          components: getPowerComponents(profile),
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      if (selectedValue === "rocket") {
        await interaction.reply({
          embeds: [buildRocketEmbed(profile)],
          files: [createImageAttachment("rocket")],
          components: getRocketComponents(profile),
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      if (selectedValue === "radio") {
        await interaction.reply({
          embeds: [buildRadioEmbed(profile)],
          files: [createImageAttachment("radio")],
          components: getRadioComponents(profile),
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      const pages = {
        hack: ["نظام الهاك", "محاكاة اختراق خيالية داخل عالم RP."],
        levels: ["اللفلات", `مستواك: ${profile.level}\nنقاط الخبرة: ${profile.xp}`],
        inventory: [
          "المخزون",
          `الموارد الحالية: ${getTotalInventoryCount(profile)}\n` +
          `سبائك معززة: ${profile.inventory.alloys}\n` +
          `وقود صاروخي: ${profile.inventory.fuel}\n` +
          `شرائح تحكم: ${profile.inventory.circuits}`
        ],
        missions: ["المهام السرية", "لا توجد مهام جديدة حالياً."]
      };

      const page = pages[selectedValue];
      if (!page || !IMAGES[selectedValue]) return;

      const sectionAttachment = createImageAttachment(selectedValue);

      const embed = new EmbedBuilder()
        .setColor("#990000")
        .setTitle(page[0])
        .setDescription(page[1])
        .setImage(`attachment://${IMAGES[selectedValue].name}`)
        .setFooter({ text: "UNKNOWN PATH • ETTE" });

      await interaction.reply({
        embeds: [embed],
        files: [sectionAttachment],
        flags: MessageFlags.Ephemeral
      });
      return;
    }

    if (interaction.customId === "power_city_select") {
      profile.selectedCity = interaction.values[0];
      await interaction.update({
        embeds: [buildPowerEmbed(profile)],
        files: [createImageAttachment("power")],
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
        files: [createImageAttachment("radio")],
        components: getRadioComponents(profile)
      });
      return;
    }
  }

  if (interaction.isButton()) {
    const profile = getProfile(interaction.user.id);

    if (interaction.customId === "power_off_btn") {
      powerState[profile.selectedCity] = false;
      await interaction.update({
        embeds: [buildPowerEmbed(profile)],
        files: [createImageAttachment("power")],
        components: getPowerComponents(profile)
      });
      return;
    }

    if (interaction.customId === "power_on_btn") {
      powerState[profile.selectedCity] = true;
      await interaction.update({
        embeds: [buildPowerEmbed(profile)],
        files: [createImageAttachment("power")],
        components: getPowerComponents(profile)
      });
      return;
    }

    if (interaction.customId === "rocket_supply_btn") {
      profile.inventory.alloys = Math.max(
        profile.inventory.alloys,
        ROCKET_REQUIREMENTS.alloys
      );
      profile.inventory.fuel = Math.max(
        profile.inventory.fuel,
        ROCKET_REQUIREMENTS.fuel
      );
      profile.inventory.circuits = Math.max(
        profile.inventory.circuits,
        ROCKET_REQUIREMENTS.circuits
      );

      await interaction.update({
        embeds: [buildRocketEmbed(profile)],
        files: [createImageAttachment("rocket")],
        components: getRocketComponents(profile)
      });
      return;
    }

    if (interaction.customId === "rocket_reset_btn") {
      profile.rocketBuilding = false;
      profile.rocketReady = false;
      profile.rocketProgress = 0;
      profile.rocketRemainingSec = 0;

      await interaction.update({
        embeds: [buildRocketEmbed(profile)],
        files: [createImageAttachment("rocket")],
        components: getRocketComponents(profile)
      });
      return;
    }

    if (interaction.customId === "rocket_start_btn") {
      const hasAlloys = profile.inventory.alloys >= ROCKET_REQUIREMENTS.alloys;
      const hasFuel = profile.inventory.fuel >= ROCKET_REQUIREMENTS.fuel;
      const hasCircuits = profile.inventory.circuits >= ROCKET_REQUIREMENTS.circuits;

      if (!hasAlloys || !hasFuel || !hasCircuits) {
        await interaction.reply({
          content:
            "لا تكتمل المتطلبات بعد. استخدم زر (تزويد المتطلبات الفورية) أولاً لتأمين المواد المطلوبة.",
          flags: MessageFlags.Ephemeral
        });
        return;
      }

      profile.inventory.alloys -= ROCKET_REQUIREMENTS.alloys;
      profile.inventory.fuel -= ROCKET_REQUIREMENTS.fuel;
      profile.inventory.circuits -= ROCKET_REQUIREMENTS.circuits;

      profile.rocketBuilding = true;
      profile.rocketReady = false;
      profile.rocketProgress = 0;
      profile.rocketRemainingSec = ROCKET_REQUIREMENTS.buildDurationSec;

      await interaction.update({
        embeds: [buildRocketEmbed(profile)],
        files: [createImageAttachment("rocket")],
        components: getRocketComponents(profile)
      });

      const totalSteps = 6;
      const stepIntervalMs = (ROCKET_REQUIREMENTS.buildDurationSec * 1000) / totalSteps;
      let currentStep = 0;

      const timer = setInterval(async () => {
        currentStep += 1;

        if (!profile.rocketBuilding) {
          clearInterval(timer);
          return;
        }

        if (currentStep < totalSteps) {
          profile.rocketProgress = Math.round((currentStep / totalSteps) * 100);
          profile.rocketRemainingSec = Math.max(
            0,
            Math.round(
              ROCKET_REQUIREMENTS.buildDurationSec -
                (currentStep * ROCKET_REQUIREMENTS.buildDurationSec) / totalSteps
            )
          );

          try {
            await interaction.editReply({
              embeds: [buildRocketEmbed(profile)],
              files: [createImageAttachment("rocket")],
              components: getRocketComponents(profile)
            });
          } catch (_) {
            clearInterval(timer);
          }
        } else {
          clearInterval(timer);
          profile.rocketBuilding = false;
          profile.rocketReady = true;
          profile.rocketProgress = 100;
          profile.rocketRemainingSec = 0;
          profile.xp += 150;
          profile.level = Math.floor(profile.xp / 200) + 1;

          try {
            await interaction.editReply({
              embeds: [buildRocketEmbed(profile)],
              files: [createImageAttachment("rocket")],
              components: getRocketComponents(profile)
            });
          } catch (_) {}
        }
      }, stepIntervalMs);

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

  if (interaction.isModalSubmit()) {
    if (interaction.customId === "radio_transmit_modal") {
      const profile = getProfile(interaction.user.id);
      const freq = interaction.fields.getTextInputValue("radio_freq_input").trim();
      const msg = interaction.fields.getTextInputValue("radio_msg_input").trim();

      profile.radioFreq = freq || profile.radioFreq;
      profile.lastRadioMessage = `[${profile.radioChannel} | ${profile.radioFreq}]: ${msg}`;

      await interaction.update({
        embeds: [buildRadioEmbed(profile)],
        files: [createImageAttachment("radio")],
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
