import Kernel from '@onkernel/sdk';
import { chromium } from 'playwright-core';

export class KernelClient {
  private kernel: Kernel;
  private currentBrowser: any = null;
  private playwrightBrowser: any = null;
  private playwrightPage: any = null;
  private sessionId: string | null = null;

  constructor() {
    this.kernel = new Kernel({
      apiKey: process.env.KERNEL_API_KEY!,
    });
  }

  async createOrRestoreSession(sessionId?: string) {
    try {
      // Always create a persistent session with a consistent ID
      const persistentSessionId = sessionId || 'kernel-browser-poc-main-session';
      
      // First, try to list existing sessions to see if our persistent session exists
      try {
        const existingSessions = await this.kernel.browsers.list();
        const existingSession = existingSessions.find((session: any) => 
          session.persistence?.id === persistentSessionId || 
          (session as any).session_id === persistentSessionId
        );
        
        if (existingSession) {
          console.log('✅ Found existing persistent session:', persistentSessionId);
          this.currentBrowser = existingSession;
          this.sessionId = persistentSessionId;
          
          // Connect Playwright to existing session
          if (this.currentBrowser.cdp_ws_url) {
            await this.connectPlaywright();
          }
          
          return {
            sessionId: this.sessionId,
            liveViewUrl: this.currentBrowser.browser_live_view_url,
            cdpUrl: this.currentBrowser.cdp_ws_url,
            isActive: true,
            browser: this.currentBrowser
          };
        }
      } catch (error) {
        console.log('Could not list existing sessions, creating new one:', error);
      }
      
      const browserOptions = {
        persistence: { id: persistentSessionId },
        headless: false,
        stealth: true,
      };

      console.log('Creating new persistent browser with options:', browserOptions);
      
      this.currentBrowser = await this.kernel.browsers.create(browserOptions);
      
      // Store session info
      this.sessionId = persistentSessionId;
      
      // Connect Playwright to the browser via CDP
      if (this.currentBrowser.cdp_ws_url) {
        await this.connectPlaywright();
      }
      
      console.log('✅ Browser created successfully:', {
        sessionId: this.sessionId,
        liveViewUrl: this.currentBrowser.browser_live_view_url,
        cdpUrl: this.currentBrowser.cdp_ws_url,
        playwrightConnected: !!this.playwrightPage
      });

      return {
        sessionId: this.sessionId,
        liveViewUrl: this.currentBrowser.browser_live_view_url,
        cdpUrl: this.currentBrowser.cdp_ws_url,
        isActive: true,
        browser: this.currentBrowser
      };
    } catch (error: any) {
      console.error('Failed to create/restore browser session:', error);
      
      // Handle specific error cases
      if (error.status === 429) {
        throw new Error('Browser session limit reached. Please try again later or contact support to increase your limit.');
      } else if (error.message?.includes('max_persistent_sessions')) {
        throw new Error('Maximum number of persistent browser sessions reached. Please close some existing sessions and try again.');
      }
      
      throw error;
    }
  }

  private async connectPlaywright() {
    try {
      this.playwrightBrowser = await chromium.connectOverCDP(this.currentBrowser.cdp_ws_url);
      const contexts = this.playwrightBrowser.contexts();
      if (contexts.length > 0) {
        const pages = contexts[0].pages();
        this.playwrightPage = pages.length > 0 ? pages[0] : await contexts[0].newPage();
      } else {
        const context = await this.playwrightBrowser.newContext();
        this.playwrightPage = await context.newPage();
      }
      console.log('✅ Playwright connected via CDP');
    } catch (error) {
      console.error('Failed to connect Playwright via CDP:', error);
    }
  }

  async executeAction(action: any) {
    if (!this.playwrightPage) throw new Error('No browser session available');
    
    try {
      console.log('Executing action:', JSON.stringify(action, null, 2));
      
      // Handle array of actions - just take the first one
      if (Array.isArray(action)) {
        console.log('⚠️ Received array of actions, taking first one only');
        action = action[0];
      }
      
      console.log('Action type:', action.type || action.action);
      
      // Use Playwright methods via CDP connection
      const actionType = action.type || action.action;
      switch (actionType) {
        case 'navigate':
          const url = action.url || action.parameters?.url;
          await this.playwrightPage.goto(url);
          return { success: true, result: { url } };
          
        case 'click':
          const selector = action.selector || action.parameters?.selector;
          await this.playwrightPage.click(selector);
          return { success: true, result: { selector } };
          
        case 'type':
          const typeSelector = action.selector || action.parameters?.selector;
          const text = action.text || action.parameters?.text;
          await this.playwrightPage.fill(typeSelector, text);
          return { success: true, result: { selector: typeSelector, text } };
          
        case 'screenshot':
          const screenshot = await this.playwrightPage.screenshot({ encoding: 'base64' });
          return { success: true, result: { screenshot } };
          
        case 'scroll':
          const direction = action.direction || action.parameters?.direction || 'down';
          const amount = action.amount || action.parameters?.amount || 100;
          const scrollAmount = direction === 'up' ? -amount : amount;
          await this.playwrightPage.evaluate((pixels: number) => {
            window.scrollBy(0, pixels);
          }, scrollAmount);
          return { success: true, result: { direction, amount } };
          
        case 'extract':
          const extractSelector = action.selector || action.parameters?.selector || 'body';
          const extractedText = await this.playwrightPage.textContent(extractSelector);
          return { success: true, result: { text: extractedText } };
          
        case 'unknown':
          // Handle unknown actions by trying to parse the original input
          const originalInput = action.parameters?.originalInput || action.originalInput;
          if (originalInput && originalInput.toLowerCase().includes('search')) {
            // Default to navigate to Google search
            const searchQuery = originalInput.replace(/search for|search/gi, '').replace(/"/g, '').trim();
            const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(searchQuery)}`;
            await this.playwrightPage.goto(searchUrl);
            return { success: true, result: { url: searchUrl, query: searchQuery } };
          }
          return { success: false, error: `Unable to process action: ${originalInput || 'unknown command'}` };
          
        default:
          throw new Error(`Unknown action type: ${actionType}`);
      }
    } catch (error: any) {
      console.error('Action execution failed:', error);
      return { success: false, error: error.message || 'Unknown error' };
    }
  }

  async closeBrowser() {
    if (this.currentBrowser && this.sessionId) {
      try {
        // Close Playwright connections first
        if (this.playwrightBrowser) {
          await this.playwrightBrowser.close();
          this.playwrightBrowser = null;
          this.playwrightPage = null;
        }
        
        // Then delete the OnKernel session
        await this.kernel.browsers.deleteByID(this.sessionId);
        console.log('✅ Browser session closed successfully');
      } catch (error) {
        console.error('Failed to close browser session:', error);
      }
      this.currentBrowser = null;
      this.sessionId = null;
    }
  }

  async listSessions() {
    try {
      const sessions = await this.kernel.browsers.list();
      console.log('Available browser sessions:', sessions);
      return sessions;
    } catch (error) {
      console.error('Failed to list browser sessions:', error);
      return [];
    }
  }

  async deleteSession(sessionId: string) {
    try {
      await this.kernel.browsers.deleteByID(sessionId);
      console.log('✅ Deleted browser session:', sessionId);
    } catch (error) {
      console.error('Failed to delete browser session:', error);
      throw error;
    }
  }

  async cleanupOldSessions() {
    try {
      const sessions = await this.listSessions();
      console.log(`Found ${sessions.length} total sessions`);
      
      // Keep only the current session and delete others
      for (const session of sessions) {
        const sessionId = (session as any).session_id || (session as any).id || (session as any).persistence?.id;
        if (sessionId && sessionId !== this.sessionId) {
          try {
            await this.deleteSession(sessionId);
            console.log('🧹 Cleaned up old session:', sessionId);
          } catch (error) {
            console.warn('Failed to cleanup session:', sessionId, error);
          }
        }
      }
    } catch (error) {
      console.error('Failed to cleanup old sessions:', error);
    }
  }

  getSessionInfo() {
    console.log('🔍 KernelClient state check:', {
      sessionId: this.sessionId,
      hasBrowser: !!this.currentBrowser,
      hasPlaywrightPage: !!this.playwrightPage,
      browserLiveUrl: this.currentBrowser?.browser_live_view_url
    });
    
    return {
      sessionId: this.sessionId,
      liveViewUrl: this.currentBrowser?.browser_live_view_url,
      cdpUrl: this.currentBrowser?.cdp_ws_url,
      isActive: !!this.currentBrowser && !!this.playwrightPage,
      browser: this.currentBrowser
    };
  }
}
