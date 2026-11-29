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

client.once("ready", () => {
  console.log(`الطريق المجهول يعمل باسم ${client.user.tag}`);
});

client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand() &&
      !interaction.isButton()) return;

  if (interaction.isChatInputCommand()) {
    if (interaction.commandName !== "panel") return;

    const embed = new EmbedBuilder()
      .setColor("#b00000")
      .setTitle("الطريق المجهول")
      .setDescription(
        "مرحباً بك في مركز العمليات السري\n\n" +
        "اختر النظام الذي تريد الدخول إليه."
      )
      .setFooter({ text: "UNKNOWN PATH • RP SYSTEM" });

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
      hack: ["نظام الهاك", "محاكاة اختراق خيالية ضمن عالم RP."],
      levels: ["نظام اللفلات", "مستواك الحالي: 1\nXP: 0"],
      power: ["نظام الكهرباء", "اختر المدينة لبدء حدث انقطاع كهرباء RP."],
      rocket: ["الصاروخ الباليستي", "نظام تصنيع خيالي باستخدام موارد اللعبة فقط."],
      radio: ["راديو الطوارئ", "حالة الراديو: جاهز للعمل في سيناريو RP."]
    };

    const page = pages[interaction.customId];
    if (!page) return;

    const embed = new EmbedBuilder()
      .setColor("#b00000")
      .setTitle(page[0])
      .setDescription(page[1])
      .setFooter({ text: "UNKNOWN PATH • RP SYSTEM" });

    await interaction.reply({
      embeds: [embed],
      ephemeral: true
    });
  }
});

if (!TOKEN) {
  console.log("أضف DISCORD_TOKEN في إعدادات الاستضافة.");
} else {
  client.login(TOKEN);
}
