// BrowserAgent is now simplified since we use the Kernel SDK's built-in methods
// This class is kept for backward compatibility but delegates to the SDK

export class BrowserAgent {
  constructor(private kernelBrowser: any) {}

  async navigate(url: string) {
    return await this.kernelBrowser.navigate(url);
  }

  async click(selector: string) {
    return await this.kernelBrowser.click(selector);
  }

  async type(selector: string, text: string) {
    return await this.kernelBrowser.type(selector, text);
  }

  async screenshot() {
    return await this.kernelBrowser.screenshot();
  }

  async extractText(selector?: string) {
    return await this.kernelBrowser.extractText(selector);
  }

  async scroll(direction: 'up' | 'down', amount: number = 100) {
    return await this.kernelBrowser.scroll({ direction, amount });
  }

  async waitForSelector(selector: string, timeout: number = 30000) {
    return await this.kernelBrowser.waitForSelector(selector, { timeout });
  }

  async executeCustomScript(script: string) {
    return await this.kernelBrowser.evaluate(script);
  }
}
