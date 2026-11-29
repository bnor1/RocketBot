
const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder
} = require("discord.js");

const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

const TOKEN = process.env.DISCORD_TOKEN;

const command = new SlashCommandBuilder()
  .setName("ette")
  .setDescription("فتح قائمة الطريق المجهول");

client.once("ready", async () => {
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

    const embed = new EmbedBuilder()
      .setColor("#990000")
      .setTitle("UNKNOWN PATH")
      .setDescription(
        "مرحباً بك في الطريق المجهول\n\n" +
        "اختر النظام الذي تريد استخدامه من القائمة."
      )
      .setFooter({ text: "ETTE • SECRET SYSTEM" });

    const menu = new StringSelectMenuBuilder()
      .setCustomId("ette_menu")
      .setPlaceholder("اختر النظام")
      .addOptions(
        { label: "نظام الهاك", value: "hack", emoji: "💻" },
        { label: "نظام اللفلات", value: "levels", emoji: "⭐" },
        { label: "قطع كهرباء المدن", value: "power", emoji: "⚡" },
        { label: "الصاروخ الباليستي الخيالي", value: "rocket", emoji: "🚀" },
        { label: "راديو الطوارئ", value: "radio", emoji: "📻" },
        { label: "المخزون", value: "inventory", emoji: "📦" },
        { label: "المهام السرية", value: "missions", emoji: "🔒" }
      );

    const row = new ActionRowBuilder().addComponents(menu);

    await interaction.reply({
      embeds: [embed],
      components: [row]
    });
  }

  if (interaction.isStringSelectMenu()) {
    if (interaction.customId !== "ette_menu") return;

    const pages = {
      hack: ["نظام الهاك", "محاكاة اختراق خيالية داخل عالم RP."],
      levels: ["اللفلات", "مستواك: 1\nنقاط الخبرة: 0"],
      power: ["الكهرباء", "اختر المدينة في سيناريو انقطاع الكهرباء الخيالي:\nلوس سانتوس\nساندي شور\nبوليتو باي"],
      rocket: ["الصاروخ الباليستي", "نظام تصنيع خيالي يعتمد على موارد اللعبة."],
      radio: ["راديو الطوارئ", "حالة الجهاز: جاهز."],
      inventory: ["المخزون", "الموارد الحالية: 0"],
      missions: ["المهام السرية", "لا توجد مهام جديدة حالياً."]
    };

    const page = pages[interaction.values[0]];

    const embed = new EmbedBuilder()
      .setColor("#990000")
      .setTitle(page[0])
      .setDescription(page[1])
      .setFooter({ text: "UNKNOWN PATH • ETTE" });

    await interaction.reply({
      embeds: [embed],
      ephemeral: true
    });
  }
});

if (!TOKEN) {
  console.log("DISCORD_TOKEN is missing");
} else {
  client.login(TOKEN);
}

