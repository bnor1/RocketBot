
const {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

const TOKEN = process.env.DISCORD_TOKEN;

client.once("ready", async () => {
  console.log(`Unknown Path Online: ${client.user.tag}`);

  await client.application.commands.set([
    {
      name: "panel",
      description: "فتح لوحة الطريق المجهول"
    }
  ]);

  console.log("تم تسجيل أمر panel");
});

client.on("interactionCreate", async interaction => {
  if (interaction.isChatInputCommand()) {
    if (interaction.commandName !== "panel") return;

    const embed = new EmbedBuilder()
      .setColor("#990000")
      .setTitle("UNKNOWN PATH")
      .setDescription(
        "مرحباً بك في مركز العمليات\n" +
        "اختر النظام المطلوب من القائمة."
      )
      .setFooter({ text: "الطريق المجهول | RP SYSTEM" });

    const row1 = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("hack")
        .setLabel("نظام الهاك")
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId("levels")
        .setLabel("اللفلات")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId("power")
        .setLabel("الكهرباء")
        .setStyle(ButtonStyle.Danger)
    );

    const row2 = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("rocket")
        .setLabel("الصاروخ الخيالي")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId("radio")
        .setLabel("راديو الطوارئ")
        .setStyle(ButtonStyle.Secondary)
    );

    await interaction.reply({
      embeds: [embed],
      components: [row1, row2]
    });
  }

  if (interaction.isButton()) {
    const pages = {
      hack: ["نظام الهاك", "محاكاة اختراق خيالية داخل عالم RP."],
      levels: ["نظام اللفلات", "المستوى الحالي: 1\nنقاط الخبرة: 0"],
      rocket: ["الصاروخ الباليستي", "تصنيع خيالي بموارد اللعبة فقط."],
      radio: ["راديو الطوارئ", "حالة الجهاز: جاهز في سيناريو RP."]
    };

    if (interaction.customId === "power") {
      const embed = new EmbedBuilder()
        .setColor("#990000")
        .setTitle("نظام الكهرباء")
        .setDescription("اختر المدينة لبدء حدث انقطاع كهرباء خيالي.");

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("city_ls").setLabel("لوس سانتوس").setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId("city_ss").setLabel("ساندي شور").setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId("city_pb").setLabel("بوليتو باي").setStyle(ButtonStyle.Danger)
      );

      return interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
    }

    const cities = {
      city_ls: "لوس سانتوس",
      city_ss: "ساندي شور",
      city_pb: "بوليتو باي"
    };

    if (cities[interaction.customId]) {
      return interaction.reply({
        content: `تم تسجيل حدث انقطاع الكهرباء في ${cities[interaction.customId]} ضمن سيناريو RP.`,
        ephemeral: true
      });
    }

    const page = pages[interaction.customId];
    if (!page) return;

    const embed = new EmbedBuilder()
      .setColor("#990000")
      .setTitle(page[0])
      .setDescription(page[1])
      .setFooter({ text: "UNKNOWN PATH | RP SYSTEM" });

    await interaction.reply({ embeds: [embed], ephemeral: true });
  }
});

client.login(TOKEN);

