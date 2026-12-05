const nodemailer = require('nodemailer');
const pug = require('pug');
const path = require('node:path');
const { convert } = require('html-to-text');

module.exports = class Email {
  constructor(user, url) {
    this.to = user.email;
    this.from = `Jonas Schmedtmann <${process.env.EMAIL_FROM}>`;
    this.firstName = user.name.split(' ')[0];
    this.url = url;
  }

  createNewTransport() {
    if (process.env.NODE_ENV === 'production') {
      // Integrate email service
    } else {
      const transporter = nodemailer.createTransport({
        host: process.env.EMAIL_HOST,
        port: process.env.EMAIL_PORT,
        auth: {
          user: process.env.EMAIL_USER,
          pass: process.env.EMAIL_PASS,
        },
      });
      return transporter;
    }
  }

  async sendEmail(template, subject) {
    const transporter = this.createNewTransport();
    const html = pug.renderFile(path.resolve(__dirname, `../views/email/${template}.pug`), {
      firstName: this.firstName,
      url: this.url,
      subject,
    });
    const text = convert(html);

    const mailOptions = {
      from: this.from,
      to: this.to,
      subject: subject,
      text,
      html,
    };
    await transporter.sendMail(mailOptions);
  }

  async sendWelcome() {
    await this.sendEmail('welcome', 'Welcome to Natour family!');
  }

  async sendPasswordReset() {
    await this.sendEmail('password-reset', 'Your password reset url (Valid for 10 minutes)');
  }
};
