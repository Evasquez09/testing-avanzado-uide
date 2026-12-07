const { Builder, By, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');

async function browser() {
  const options = new chrome.Options().addArguments('--headless=new', '--disable-dev-shm-usage',
    '--window-size=1280,900', '--no-sandbox');
  if (process.env.CHROME_BIN) options.setChromeBinaryPath(process.env.CHROME_BIN);
  return new Builder().forBrowser('chrome').setChromeOptions(options).build();
}

async function openLab(driver, url) {
  await driver.get(url + '/lab.html');
  const button = await driver.wait(until.elementLocated(By.css('[data-cotizar]')), 5000);
  await driver.wait(until.elementIsEnabled(button), 5000);
}

async function selectValues(driver, input) {
  await driver.executeScript(function (values) {
    const form = document.querySelector('[data-quote-form]');
    for (const [name, value] of Object.entries(values)) {
      const control = form.elements.namedItem(name);
      if (!control) throw new Error('Control ausente: ' + name);
      control.value = value;
      if (control.value !== value) throw new Error('Nivel ausente: ' + value);
      control.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }, input);
}

async function submit(driver) {
  const output = await driver.findElement(By.id('quote-result'));
  const before = await output.getAttribute('data-request');
  await driver.findElement(By.css('[data-cotizar]')).click();
  await driver.wait(async () => (await output.getAttribute('data-request')) !== before, 5000,
    'El cotizador no devolvió un resultado');
  const result = JSON.parse(await output.getAttribute('data-value'));
  if (result.error) throw new Error(result.error);
  return result;
}

module.exports = { browser, openLab, selectValues, submit };
