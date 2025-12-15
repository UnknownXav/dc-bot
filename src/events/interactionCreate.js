import { queueModel } from "../database/models/queue.js"
import { ticketModel } from "../database/models/ticket.js"
import { verificationModel } from "../database/models/verification.js"
import { orderModel } from "../database/models/order.js"
import { paymentModel } from "../database/models/payment.js"
import {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ChannelType,
  PermissionFlagsBits,
  MessageFlags, // Add this import for MessageFlags
} from "discord.js"

export default {
  name: "interactionCreate",
  async execute(interaction) {
    // Handle slash commands
    if (interaction.isChatInputCommand()) {
      const command = interaction.client.commands.get(interaction.commandName)

      if (!command) {
        console.error(`No command matching ${interaction.commandName} was found.`)
        return
      }

      try {
        await command.execute(interaction)
      } catch (error) {
        console.error(`Error executing ${interaction.commandName}:`, error)
        const replyMethod = interaction.replied || interaction.deferred ? "followUp" : "reply"
        await interaction[replyMethod]({
          content: "There was an error while executing this command!",
          ephemeral: true,
        })
      }
    }

    // Handle select menu interactions
    if (interaction.isStringSelectMenu()) {
      if (interaction.customId === "queue_service_select") {
        await handleQueueServiceSelect(interaction)
      } else if (interaction.customId === "queue_admin_service_select") {
        await handleQueueAdminServiceSelect(interaction)
      } else if (interaction.customId === "ticket_type_select") {
        await handleTicketTypeSelect(interaction)
      }
    }

    // Handle button interactions
    if (interaction.isButton()) {
      if (interaction.customId.startsWith("queue_join_")) {
        await handleQueueJoin(interaction)
      } else if (interaction.customId.startsWith("queue_leave_")) {
        await handleQueueLeave(interaction)
      } else if (interaction.customId.startsWith("queue_admin_complete_")) {
        await handleQueueComplete(interaction)
      } else if (interaction.customId.startsWith("queue_admin_remove_")) {
        await handleQueueRemove(interaction)
      } else if (interaction.customId === "ticket_close") {
        await handleTicketClose(interaction)
      } else if (interaction.customId === "ticket_order") {
        await handleTicketOrderClick(interaction)
      } else if (interaction.customId === "ticket_report") {
        await handleTicketReportClick(interaction)
      } else if (interaction.customId === "ticket_others") {
        await handleTicketOthersClick(interaction)
      } else if (interaction.customId === "order_confirm_yes") {
        await handleOrderConfirmYes(interaction)
      } else if (interaction.customId === "order_confirm_no") {
        await handleOrderConfirmNo(interaction)
      } else if (interaction.customId.startsWith("payment_")) {
        await handlePaymentMethodSelect(interaction)
      } else if (interaction.customId === "verify_start") {
        await handleVerifyStart(interaction)
      } else if (interaction.customId === "verify_submit") {
        await handleVerifySubmit(interaction)
      } else if (interaction.customId === "order_form_start") {
        await handleOrderFormStart(interaction)
      }
    }

    if (interaction.isModalSubmit()) {
      if (interaction.customId.startsWith("ticket_modal_")) {
        await handleTicketModalSubmit(interaction)
      } else if (interaction.customId === "captcha_modal") {
        await handleCaptchaModalSubmit(interaction)
      }
    }
  },
}

async function handleQueueServiceSelect(interaction) {
  const service = interaction.values[0]
  const serviceName = getServiceName(service)

  const queue = queueModel.getAll(service)
  const userPosition = queueModel.getPosition(interaction.user.id, service)

  const embed = new EmbedBuilder().setTitle(`${serviceName} Queue`).setColor(0x5865f2).setTimestamp()

  if (queue.length === 0) {
    embed.setDescription("The queue is currently empty.")
  } else {
    const queueList = queue
      .slice(0, 10)
      .map((entry) => `**${entry.position}.** <@${entry.user_id}>`)
      .join("\n")
    embed.setDescription(queueList)
    embed.setFooter({ text: `Total in queue: ${queue.length}` })
  }

  if (userPosition) {
    embed.addFields({
      name: "Your Position",
      value: `You are currently #${userPosition.position} in the queue`,
      inline: false,
    })
  }

  const buttons = new ActionRowBuilder()

  if (userPosition) {
    buttons.addComponents(
      new ButtonBuilder().setCustomId(`queue_leave_${service}`).setLabel("Leave Queue").setStyle(ButtonStyle.Danger),
    )
  } else {
    buttons.addComponents(
      new ButtonBuilder().setCustomId(`queue_join_${service}`).setLabel("Join Queue").setStyle(ButtonStyle.Success),
    )
  }

  await interaction.update({
    embeds: [embed],
    components: [buttons],
  })
}

async function handleQueueAdminServiceSelect(interaction) {
  const service = interaction.values[0]
  const serviceName = getServiceName(service)

  const queue = queueModel.getAll(service)

  const embed = new EmbedBuilder().setTitle(`${serviceName} Queue (Admin View)`).setColor(0xed4245).setTimestamp()

  if (queue.length === 0) {
    embed.setDescription("The queue is currently empty.")
    await interaction.update({
      embeds: [embed],
      components: [],
    })
    return
  }

  const queueList = queue.map((entry) => `**${entry.position}.** <@${entry.user_id}> (ID: ${entry.user_id})`).join("\n")
  embed.setDescription(queueList)
  embed.setFooter({ text: `Total in queue: ${queue.length}` })

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`queue_admin_complete_${service}`)
      .setLabel("Complete First")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`queue_admin_remove_${service}`)
      .setLabel("Remove First")
      .setStyle(ButtonStyle.Danger),
  )

  await interaction.update({
    embeds: [embed],
    components: [buttons],
  })
}

async function handleQueueJoin(interaction) {
  const service = interaction.customId.replace("queue_join_", "")
  const serviceName = getServiceName(service)

  // Check if user is already in queue
  const existing = queueModel.getPosition(interaction.user.id, service)
  if (existing) {
    await interaction.reply({
      content: "You are already in this queue!",
      ephemeral: true,
    })
    return
  }

  queueModel.add(interaction.user.id, interaction.user.tag, service)
  const position = queueModel.getPosition(interaction.user.id, service)

  await interaction.reply({
    content: `You have joined the **${serviceName}** queue at position #${position.position}`,
    ephemeral: true,
  })

  // Update the original message
  const queue = queueModel.getAll(service)
  const embed = new EmbedBuilder().setTitle(`${serviceName} Queue`).setColor(0x5865f2).setTimestamp()

  const queueList = queue
    .slice(0, 10)
    .map((entry) => `**${entry.position}.** <@${entry.user_id}>`)
    .join("\n")
  embed.setDescription(queueList)
  embed.setFooter({ text: `Total in queue: ${queue.length}` })

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`queue_leave_${service}`).setLabel("Leave Queue").setStyle(ButtonStyle.Danger),
  )

  await interaction.message.edit({
    embeds: [embed],
    components: [buttons],
  })
}

async function handleQueueLeave(interaction) {
  const service = interaction.customId.replace("queue_leave_", "")
  const serviceName = getServiceName(service)

  const removed = queueModel.remove(interaction.user.id, service)

  if (removed === 0) {
    await interaction.reply({
      content: "You are not in this queue!",
      ephemeral: true,
    })
    return
  }

  queueModel.updatePositions(service)

  await interaction.reply({
    content: `You have left the **${serviceName}** queue.`,
    ephemeral: true,
  })

  // Update the original message
  const queue = queueModel.getAll(service)
  const embed = new EmbedBuilder().setTitle(`${serviceName} Queue`).setColor(0x5865f2).setTimestamp()

  if (queue.length === 0) {
    embed.setDescription("The queue is currently empty.")
  } else {
    const queueList = queue
      .slice(0, 10)
      .map((entry) => `**${entry.position}.** <@${entry.user_id}>`)
      .join("\n")
    embed.setDescription(queueList)
    embed.setFooter({ text: `Total in queue: ${queue.length}` })
  }

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`queue_join_${service}`).setLabel("Join Queue").setStyle(ButtonStyle.Success),
  )

  await interaction.message.edit({
    embeds: [embed],
    components: [buttons],
  })
}

async function handleQueueComplete(interaction) {
  if (!interaction.memberPermissions.has("ManageGuild")) {
    await interaction.reply({
      content: "You don't have permission to use this!",
      ephemeral: true,
    })
    return
  }

  const service = interaction.customId.replace("queue_admin_complete_", "")
  const serviceName = getServiceName(service)

  const queue = queueModel.getAll(service)
  if (queue.length === 0) {
    await interaction.reply({
      content: "The queue is empty!",
      ephemeral: true,
    })
    return
  }

  const first = queue[0]
  queueModel.complete(first.user_id, service)
  queueModel.updatePositions(service)

  await interaction.reply({
    content: `Marked <@${first.user_id}> as completed in **${serviceName}** queue.`,
    ephemeral: true,
  })

  // Update the display
  const updatedQueue = queueModel.getAll(service)
  const embed = new EmbedBuilder().setTitle(`${serviceName} Queue (Admin View)`).setColor(0xed4245).setTimestamp()

  if (updatedQueue.length === 0) {
    embed.setDescription("The queue is currently empty.")
    await interaction.message.edit({
      embeds: [embed],
      components: [],
    })
    return
  }

  const queueList = updatedQueue
    .map((entry) => `**${entry.position}.** <@${entry.user_id}> (ID: ${entry.user_id})`)
    .join("\n")
  embed.setDescription(queueList)
  embed.setFooter({ text: `Total in queue: ${updatedQueue.length}` })

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`queue_admin_complete_${service}`)
      .setLabel("Complete First")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`queue_admin_remove_${service}`)
      .setLabel("Remove First")
      .setStyle(ButtonStyle.Danger),
  )

  await interaction.message.edit({
    embeds: [embed],
    components: [buttons],
  })
}

async function handleQueueRemove(interaction) {
  if (!interaction.memberPermissions.has("ManageGuild")) {
    await interaction.reply({
      content: "You don't have permission to use this!",
      ephemeral: true,
    })
    return
  }

  const service = interaction.customId.replace("queue_admin_remove_", "")
  const serviceName = getServiceName(service)

  const queue = queueModel.getAll(service)
  if (queue.length === 0) {
    await interaction.reply({
      content: "The queue is empty!",
      ephemeral: true,
    })
    return
  }

  const first = queue[0]
  queueModel.remove(first.user_id, service)
  queueModel.updatePositions(service)

  await interaction.reply({
    content: `Removed <@${first.user_id}> from **${serviceName}** queue.`,
    ephemeral: true,
  })

  // Update the display
  const updatedQueue = queueModel.getAll(service)
  const embed = new EmbedBuilder().setTitle(`${serviceName} Queue (Admin View)`).setColor(0xed4245).setTimestamp()

  if (updatedQueue.length === 0) {
    embed.setDescription("The queue is currently empty.")
    await interaction.message.edit({
      embeds: [embed],
      components: [],
    })
    return
  }

  const queueList = updatedQueue
    .map((entry) => `**${entry.position}.** <@${entry.user_id}> (ID: ${entry.user_id})`)
    .join("\n")
  embed.setDescription(queueList)
  embed.setFooter({ text: `Total in queue: ${updatedQueue.length}` })

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`queue_admin_complete_${service}`)
      .setLabel("Complete First")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`queue_admin_remove_${service}`)
      .setLabel("Remove First")
      .setStyle(ButtonStyle.Danger),
  )

  await interaction.message.edit({
    embeds: [embed],
    components: [buttons],
  })
}

async function handleTicketTypeSelect(interaction) {
  const ticketType = interaction.values[0]

  const modal = new ModalBuilder()
    .setCustomId(`ticket_modal_${ticketType}`)
    .setTitle(`Create ${capitalizeFirst(ticketType)} Ticket`)

  const descriptionInput = new TextInputBuilder()
    .setCustomId("ticket_description")
    .setLabel("Description")
    .setPlaceholder("Please describe your issue or request in detail...")
    .setStyle(TextInputStyle.Paragraph)
    .setRequired(true)
    .setMinLength(10)
    .setMaxLength(1000)

  const row = new ActionRowBuilder().addComponents(descriptionInput)
  modal.addComponents(row)

  await interaction.showModal(modal)
}

async function handleTicketModalSubmit(interaction) {
  await interaction.deferReply({ ephemeral: true })

  const ticketType = interaction.customId.replace("ticket_modal_", "")
  const description = interaction.fields.getTextInputValue("ticket_description")

  try {
    // Create ticket category if it doesn't exist
    let category = interaction.guild.channels.cache.find(
      (c) => c.type === ChannelType.GuildCategory && c.name === "Tickets",
    )

    if (!category) {
      category = await interaction.guild.channels.create({
        name: "Tickets",
        type: ChannelType.GuildCategory,
      })
    }

    // Create ticket channel
    const ticketChannel = await interaction.guild.channels.create({
      name: `ticket-${interaction.user.username}`,
      type: ChannelType.GuildText,
      parent: category.id,
      permissionOverwrites: [
        {
          id: interaction.guild.id,
          deny: [PermissionFlagsBits.ViewChannel],
        },
        {
          id: interaction.user.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
          ],
        },
      ],
    })

    // Create ticket in database
    const ticketNumber = ticketModel.create(
      interaction.user.id,
      interaction.user.tag,
      ticketType,
      description,
      ticketChannel.id,
    )

    orderModel.setState(ticketChannel.id, interaction.user.id, "awaiting_start", {})

    // Send initial message
    const embed = new EmbedBuilder()
      .setTitle("Order Ticket")
      .setDescription(
        `${interaction.user}, your ticket has been created.\n\n` +
          `Please describe your order and staff will assist you shortly.\n\n` +
          `${new Date().toLocaleString()}`,
      )
      .setColor(0x5865f2)

    const buttons = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("ticket_close").setLabel("Close Ticket").setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId("order_form_start").setLabel("order form").setStyle(ButtonStyle.Secondary),
    )

    await ticketChannel.send({ embeds: [embed], components: [buttons] })

    await interaction.editReply({
      content: `Your order ticket has been created: ${ticketChannel}`,
    })
  } catch (error) {
    console.error("Error creating ticket:", error)
    await interaction.editReply({
      content: "Failed to create ticket. Please try again later.",
    })
  }
}

async function handleTicketClose(interaction) {
  const ticket = ticketModel.getByChannelId(interaction.channel.id)

  if (!ticket) {
    await interaction.reply({
      content: "This is not a valid ticket channel!",
      ephemeral: true,
    })
    return
  }

  const embed = new EmbedBuilder()
    .setTitle("Ticket Closed")
    .setDescription(`This ticket has been closed by <@${interaction.user.id}>`)
    .setColor(0xed4245)
    .setTimestamp()

  await interaction.reply({ embeds: [embed] })

  // Update database
  ticketModel.close(interaction.channel.id)

  // Archive channel after 5 seconds
  setTimeout(async () => {
    try {
      await interaction.channel.delete()
    } catch (error) {
      console.error("Error deleting ticket channel:", error)
    }
  }, 5000)
}

async function handleVerifyStart(interaction) {
  // Generate simple math captcha
  const num1 = Math.floor(Math.random() * 10) + 1
  const num2 = Math.floor(Math.random() * 10) + 1
  const answer = num1 + num2

  // Store answer temporarily (in production, use Redis or similar)
  if (!interaction.client.captchaAnswers) {
    interaction.client.captchaAnswers = new Map()
  }
  interaction.client.captchaAnswers.set(interaction.user.id, answer)

  // Create modal with captcha
  const modal = new ModalBuilder().setCustomId("captcha_modal").setTitle("Verification Captcha")

  const captchaInput = new TextInputBuilder()
    .setCustomId("captcha_answer")
    .setLabel(`What is ${num1} + ${num2}?`)
    .setPlaceholder("Enter the answer")
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(3)

  const row = new ActionRowBuilder().addComponents(captchaInput)
  modal.addComponents(row)

  await interaction.showModal(modal)

  // Auto-clear answer after 2 minutes
  setTimeout(() => {
    interaction.client.captchaAnswers?.delete(interaction.user.id)
  }, 120000)
}

async function handleVerifySubmit(interaction) {
  if (!interaction.memberPermissions.has("ManageGuild")) {
    await interaction.reply({
      content: "You don't have permission to use this!",
      ephemeral: true,
    })
    return
  }

  const userAnswer = Number.parseInt(interaction.fields.getTextInputValue("captcha_answer"))
  const correctAnswer = interaction.client.captchaAnswers?.get(interaction.user.id)

  if (!correctAnswer) {
    await interaction.reply({
      content: "Captcha expired! Please try again.",
      ephemeral: true,
    })
    return
  }

  if (userAnswer !== correctAnswer) {
    await interaction.reply({
      content: "Incorrect answer! Please try again.",
      ephemeral: true,
    })
    return
  }

  // Correct answer - verify user
  interaction.client.captchaAnswers.delete(interaction.user.id)

  // Check if already verified
  if (verificationModel.isVerified(interaction.user.id)) {
    await interaction.reply({
      content: "You are already verified!",
      ephemeral: true,
    })
    return
  }

  // Add to verified users
  verificationModel.add(interaction.user.id, interaction.user.tag)

  // Try to add verified role (if exists)
  try {
    const verifiedRole = interaction.guild.roles.cache.find((role) => role.name.toLowerCase() === "verified")
    if (verifiedRole) {
      await interaction.member.roles.add(verifiedRole)
    }
  } catch (error) {
    console.error("Error adding verified role:", error)
  }

  const embed = new EmbedBuilder()
    .setTitle("Verification Successful!")
    .setDescription("You have been successfully verified!")
    .setColor(0x57f287)
    .setTimestamp()

  await interaction.reply({
    embeds: [embed],
    ephemeral: true,
  })
}

async function handleCaptchaModalSubmit(interaction) {
  const userAnswer = Number.parseInt(interaction.fields.getTextInputValue("captcha_answer"))
  const correctAnswer = interaction.client.captchaAnswers?.get(interaction.user.id)

  if (!correctAnswer) {
    await interaction.reply({
      content: "Captcha expired! Please try again.",
      ephemeral: true,
    })
    return
  }

  if (userAnswer !== correctAnswer) {
    await interaction.reply({
      content: "Incorrect answer! Please try again.",
      ephemeral: true,
    })
    return
  }

  // Correct answer - verify user
  interaction.client.captchaAnswers.delete(interaction.user.id)

  // Check if already verified
  if (verificationModel.isVerified(interaction.user.id)) {
    await interaction.reply({
      content: "You are already verified!",
      ephemeral: true,
    })
    return
  }

  // Add to verified users
  verificationModel.add(interaction.user.id, interaction.user.tag)

  // Try to add verified role (if exists)
  try {
    const verifiedRole = interaction.guild.roles.cache.find((role) => role.name.toLowerCase() === "verified")
    if (verifiedRole) {
      await interaction.member.roles.add(verifiedRole)
    }
  } catch (error) {
    console.error("Error adding verified role:", error)
  }

  const embed = new EmbedBuilder()
    .setTitle("Verification Successful!")
    .setDescription("You have been successfully verified!")
    .setColor(0x57f287)
    .setTimestamp()

  await interaction.reply({
    embeds: [embed],
    ephemeral: true,
  })
}

function getServiceName(service) {
  const names = {
    graphic_design: "Graphic Design",
    video_editing: "Video Editing",
    web_development: "Web Development",
    content_writing: "Content Writing",
  }
  return names[service] || service
}

function capitalizeFirst(str) {
  return str.charAt(0).toUpperCase() + str.slice(1)
}

async function handleTicketReportClick(interaction) {
  // Implement ticket report handling logic here
}

async function handleTicketOthersClick(interaction) {
  // Implement ticket others handling logic here
}

async function handleTicketOrderClick(interaction) {
  const guild = interaction.guild
  const user = interaction.user

  // Check if user already has an open ticket
  const existingTicket = ticketModel.getByUserId(user.id).find((t) => t.status === "open")
  if (existingTicket) {
    await interaction.reply({
      content: "You already have an open ticket! Please close it before creating a new one.",
      flags: MessageFlags.Ephemeral,
    })
    return
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral })

  try {
    let category = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && c.name === "Tickets")

    if (!category) {
      category = await guild.channels.create({
        name: "Tickets",
        type: ChannelType.GuildCategory,
      })
    }

    // Create ticket channel in Tickets category
    const ticketChannel = await guild.channels.create({
      name: `order-${user.username}`,
      type: ChannelType.GuildText,
      parent: category.id,
      permissionOverwrites: [
        {
          id: guild.id,
          deny: [PermissionFlagsBits.ViewChannel],
        },
        {
          id: user.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
          ],
        },
      ],
    })

    // Create ticket in database
    const ticketNumber = ticketModel.create(user.id, user.tag, "order", "Order ticket", ticketChannel.id)

    orderModel.setState(ticketChannel.id, user.id, "awaiting_start", {})

    // Send initial message
    const embed = new EmbedBuilder()
      .setTitle("Order Ticket")
      .setDescription(
        `${user}, your ticket has been created.\n\n` +
          `Please describe your order and staff will assist you shortly.\n\n` +
          `${new Date().toLocaleString()}`,
      )
      .setColor(0x5865f2)

    const buttons = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("ticket_close").setLabel("Close Ticket").setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId("order_form_start").setLabel("order form").setStyle(ButtonStyle.Secondary),
    )

    await ticketChannel.send({ embeds: [embed], components: [buttons] })

    await interaction.editReply({
      content: `Your order ticket has been created: ${ticketChannel}`,
    })
  } catch (error) {
    console.error("Error creating order ticket:", error)
    await interaction.editReply({
      content: "Failed to create ticket. Please try again later.",
    })
  }
}

async function handleOrderConfirmYes(interaction) {
  const orderState = orderModel.getState(interaction.channel.id)
  if (!orderState || orderState.user_id !== interaction.user.id) {
    await interaction.reply({
      content: "This is not your order!",
      flags: MessageFlags.Ephemeral,
    })
    return
  }

  // Update state to confirmed
  orderModel.setState(interaction.channel.id, interaction.user.id, "confirmed", orderState.data)

  await interaction.reply(`**Order Confirmed. Please type \`.pay\`**`)
}

async function handleOrderConfirmNo(interaction) {
  const orderState = orderModel.getState(interaction.channel.id)
  if (!orderState || orderState.user_id !== interaction.user.id) {
    await interaction.reply({
      content: "This is not your order!",
      flags: MessageFlags.Ephemeral,
    })
    return
  }

  // Reset to start
  orderModel.setState(interaction.channel.id, interaction.user.id, "awaiting_start", {})

  await interaction.reply(
    `**Order cancelled. Let's start over.**\n\n**what item would you like to purchase?**\n*bobux , nboozt , decor, load , etc.*`,
  )
}

async function handlePaymentMethodSelect(interaction) {
  const orderState = orderModel.getState(interaction.channel.id)
  if (!orderState || orderState.user_id !== interaction.user.id) {
    await interaction.reply({
      content: "This is not your order!",
      flags: MessageFlags.Ephemeral,
    })
    return
  }

  const paymentMethod = interaction.customId.replace("payment_", "")

  const paymentData = paymentModel.getByMethod(paymentMethod)

  if (!paymentData) {
    await interaction.reply({
      content: `Payment method **${paymentMethod}** is not configured yet!`,
      flags: MessageFlags.Ephemeral,
    })
    return
  }

  const embed = new EmbedBuilder().setTitle(`${paymentData.display_name} Payment`).setColor(0x007dfe)

  let description = ""
  if (paymentData.account_number) {
    description += `**${paymentData.account_number}**\n`
  }
  if (paymentData.account_name) {
    description += `**${paymentData.account_name}**\n`
  }
  if (paymentData.instructions) {
    description += `\n${paymentData.instructions}`
  }

  if (description) {
    embed.setDescription(description)
  }

  if (paymentData.qr_code_url) {
    embed.setImage(paymentData.qr_code_url)
  }

  const components = []
  if (paymentData.account_number) {
    const button = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`copy_${paymentMethod}_number`)
        .setLabel("copy number")
        .setStyle(ButtonStyle.Secondary),
    )
    components.push(button)
  }

  await interaction.reply({ embeds: [embed], components })
}

async function handleOrderFormStart(interaction) {
  const channelId = interaction.channel.id
  const userId = interaction.user.id

  const orderState = orderModel.getState(channelId, userId)

  if (!orderState || orderState.state !== "awaiting_start") {
    await interaction.reply({
      content: "This order session has expired. Please create a new ticket.",
      flags: MessageFlags.Ephemeral,
    })
    return
  }

  // Update state to awaiting_item
  orderModel.setState(channelId, userId, "awaiting_item", orderState.data)

  // Ask first question
  await interaction.reply({
    content: "**what item would you like to purchase?**\n*bobux , nboozt , decor, load , etc.*",
  })
}
