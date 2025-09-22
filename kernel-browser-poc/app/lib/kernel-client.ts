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

  // Smart click with multiple fallback strategies
  private async smartClick(originalSelector: string): Promise<any> {
    const strategies = [
      // Strategy 1: Try original selector
      async () => {
        await this.playwrightPage.waitForSelector(originalSelector, { timeout: 10000 });
        await this.playwrightPage.click(originalSelector);
        return { selector: originalSelector, strategy: 'original' };
      },
      
      // Strategy 2: Try with different attributes if it's a button
      async () => {
        if (originalSelector.includes('button') || originalSelector.includes('btn')) {
          const fallbackSelectors = [
            `button:has-text("${this.extractTextFromSelector(originalSelector)}")`,
            `[role="button"]:has-text("${this.extractTextFromSelector(originalSelector)}")`,
            `input[type="button"]:has-text("${this.extractTextFromSelector(originalSelector)}")`,
            `input[type="submit"]:has-text("${this.extractTextFromSelector(originalSelector)}")`,
            `a:has-text("${this.extractTextFromSelector(originalSelector)}")`
          ];
          
          for (const selector of fallbackSelectors) {
            try {
              await this.playwrightPage.waitForSelector(selector, { timeout: 2000 });
              await this.playwrightPage.click(selector);
              return { selector, strategy: 'text-based-fallback' };
            } catch (e) {
              continue;
            }
          }
        }
        throw new Error('No text-based fallbacks worked');
      },
      
      // Strategy 3: Try similar elements by class/id patterns
      async () => {
        const similarSelectors = this.generateSimilarSelectors(originalSelector);
        for (const selector of similarSelectors) {
          try {
            await this.playwrightPage.waitForSelector(selector, { timeout: 2000 });
            await this.playwrightPage.click(selector);
            return { selector, strategy: 'similar-selector' };
          } catch (e) {
            continue;
          }
        }
        throw new Error('No similar selectors worked');
      },
      
      // Strategy 4: Try common button patterns on the page
      async () => {
        const commonButtonSelectors = [
          'button[type="submit"]',
          'input[type="submit"]',
          'button.btn-primary',
          'button.primary',
          '.button',
          '[role="button"]',
          'a.btn',
          'button:first-of-type'
        ];
        
        for (const selector of commonButtonSelectors) {
          try {
            const elements = await this.playwrightPage.$$(selector);
            if (elements.length > 0) {
              await this.playwrightPage.click(selector);
              return { selector, strategy: 'common-pattern' };
            }
          } catch (e) {
            continue;
          }
        }
        throw new Error('No common patterns worked');
      },
      
      // Strategy 5: Try coordinate-based click if element is visible
      async () => {
        const element = await this.playwrightPage.$(originalSelector);
        if (element) {
          const box = await element.boundingBox();
          if (box) {
            await this.playwrightPage.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
            return { selector: originalSelector, strategy: 'coordinate-click' };
          }
        }
        throw new Error('Coordinate click failed');
      }
    ];
    
    let lastError = null;
    for (const strategy of strategies) {
      try {
        console.log('🎯 Trying click strategy...');
        const result = await strategy();
        console.log('✅ Click successful with strategy:', result.strategy);
        return result;
      } catch (error: any) {
        lastError = error;
        console.log('❌ Strategy failed:', error.message || String(error));
        continue;
      }
    }
    
    throw new Error(`All click strategies failed. Last error: ${lastError?.message}`);
  }

  // Extract text content from selector for text-based matching
  private extractTextFromSelector(selector: string): string {
    // Try to extract meaningful text from selectors like button[aria-label="Submit"]
    const textMatch = selector.match(/["']([^"']+)["']/);
    if (textMatch) return textMatch[1];
    
    // Extract from common patterns
    if (selector.includes('submit')) return 'Submit';
    if (selector.includes('login')) return 'Login';
    if (selector.includes('search')) return 'Search';
    if (selector.includes('play')) return 'Play';
    if (selector.includes('pause')) return 'Pause';
    
    return '';
  }

  // Generate similar selectors based on the original
  private generateSimilarSelectors(originalSelector: string): string[] {
    const selectors = [];
    
    // If it has an ID, try class variations
    if (originalSelector.includes('#')) {
      const id = originalSelector.match(/#([^.\s\[]+)/)?.[1];
      if (id) {
        selectors.push(`.${id}`);
        selectors.push(`[id="${id}"]`);
        selectors.push(`*[id*="${id}"]`);
      }
    }
    
    // If it has a class, try ID variations
    if (originalSelector.includes('.')) {
      const className = originalSelector.match(/\.([^.\s\[]+)/)?.[1];
      if (className) {
        selectors.push(`#${className}`);
        selectors.push(`[class*="${className}"]`);
        selectors.push(`*[class*="${className}"]`);
      }
    }
    
    // Try attribute variations
    if (originalSelector.includes('[')) {
      const baseElement = originalSelector.split('[')[0] || 'button';
      selectors.push(baseElement);
      selectors.push(`${baseElement}:first-of-type`);
      selectors.push(`${baseElement}:last-of-type`);
    }
    
    return selectors;
  }

  // Smart type with fallback strategies
  private async smartType(originalSelector: string, text: string): Promise<any> {
    const strategies = [
      // Strategy 1: Try original selector
      async () => {
        await this.playwrightPage.waitForSelector(originalSelector, { timeout: 10000 });
        await this.playwrightPage.fill(originalSelector, text);
        return { selector: originalSelector, strategy: 'original' };
      },
      
      // Strategy 2: Try common input selectors
      async () => {
        const inputSelectors = [
          'input[type="text"]',
          'input[type="search"]',
          'input:not([type])',
          'textarea',
          '[contenteditable="true"]',
          'input[name*="search"]',
          'input[placeholder*="search"]'
        ];
        
        for (const selector of inputSelectors) {
          try {
            await this.playwrightPage.waitForSelector(selector, { timeout: 2000 });
            await this.playwrightPage.fill(selector, text);
            return { selector, strategy: 'common-input' };
          } catch (e) {
            continue;
          }
        }
        throw new Error('No common input selectors worked');
      }
    ];
    
    for (const strategy of strategies) {
      try {
        const result = await strategy();
        console.log('✅ Type successful with strategy:', result.strategy);
        return result;
      } catch (error: any) {
        console.log('❌ Type strategy failed:', error.message);
        continue;
      }
    }
    
    throw new Error('All type strategies failed');
  }

  // Smart waiting with page analysis
  private async smartWait(selector?: string, timeout: number = 10000): Promise<any> {
    if (selector) {
      console.log('⏳ Smart waiting for element:', selector);
      
      // Try multiple waiting strategies
      const waitStrategies = [
        // Strategy 1: Standard wait
        async () => {
          await this.playwrightPage.waitForSelector(selector, { timeout: timeout / 2 });
          return { strategy: 'standard-wait', selector };
        },
        
        // Strategy 2: Wait for element to be visible and stable
        async () => {
          await this.playwrightPage.waitForSelector(selector, { state: 'visible', timeout: timeout / 2 });
          await this.playwrightPage.waitForTimeout(500); // Let it stabilize
          return { strategy: 'visible-wait', selector };
        },
        
        // Strategy 3: Wait for similar elements
        async () => {
          const similarSelectors = this.generateSimilarSelectors(selector);
          for (const similarSelector of similarSelectors) {
            try {
              await this.playwrightPage.waitForSelector(similarSelector, { timeout: 2000 });
              return { strategy: 'similar-element-wait', selector: similarSelector };
            } catch (e) {
              continue;
            }
          }
          throw new Error('No similar elements found');
        }
      ];
      
      for (const strategy of waitStrategies) {
        try {
          const result = await strategy();
          console.log('✅ Wait successful with strategy:', result.strategy);
          return result;
        } catch (error: any) {
          console.log('❌ Wait strategy failed:', error.message);
          continue;
        }
      }
      
      throw new Error(`Could not find element: ${selector}`);
    } else {
      // Just wait for page to be ready
      console.log('⏳ Waiting for page to be ready...');
      await this.playwrightPage.waitForLoadState('networkidle', { timeout });
      return { strategy: 'page-ready' };
    }
  }

  // Analyze page for available actions
  private async analyzePage(): Promise<any> {
    console.log('🔍 Analyzing page for available actions...');
    
    try {
      const analysis = await this.playwrightPage.evaluate(() => {
        const buttons = Array.from(document.querySelectorAll('button, input[type="button"], input[type="submit"], [role="button"]'));
        const links = Array.from(document.querySelectorAll('a[href]'));
        const inputs = Array.from(document.querySelectorAll('input[type="text"], input[type="search"], textarea, [contenteditable="true"]'));
        const videos = Array.from(document.querySelectorAll('video'));
        
        return {
          url: window.location.href,
          title: document.title,
          buttons: buttons.slice(0, 10).map((el, i) => ({
            index: i + 1,
            text: el.textContent?.trim() || el.getAttribute('aria-label') || el.getAttribute('title') || '',
            selector: el.id ? `#${el.id}` : el.className ? `.${el.className.split(' ')[0]}` : `button:nth-child(${i + 1})`
          })),
          links: links.slice(0, 5).map((el, i) => ({
            index: i + 1,
            text: el.textContent?.trim() || '',
            href: el.getAttribute('href'),
            selector: el.id ? `#${el.id}` : `a:nth-child(${i + 1})`
          })),
          inputs: inputs.slice(0, 5).map((el, i) => ({
            index: i + 1,
            placeholder: el.getAttribute('placeholder') || '',
            name: el.getAttribute('name') || '',
            selector: el.id ? `#${el.id}` : el.getAttribute('name') ? `[name="${el.getAttribute('name')}"]` : `input:nth-child(${i + 1})`
          })),
          hasVideo: videos.length > 0,
          isYouTube: window.location.href.includes('youtube.com'),
          isGoogle: window.location.href.includes('google.com')
        };
      });
      
      console.log('📊 Page analysis completed:', JSON.stringify(analysis, null, 2));
      return analysis;
    } catch (error: any) {
      console.error('❌ Page analysis failed:', error);
      return { error: error.message };
    }
  }

  async executeAction(action: any) {
    if (!this.playwrightPage) throw new Error('No browser session available');
    
    try {
      console.log('🎬 Executing action:', JSON.stringify(action, null, 2));
      
      // Handle array of actions - just take the first one
      if (Array.isArray(action)) {
        console.log('⚠️ Received array of actions, taking first one only');
        action = action[0];
      }
      
      // Normalize action format - handle both {action, parameters} and {type, ...params}
      const actionType = action.action || action.type;
      const params = action.parameters || action;
      
      console.log('🎯 Action type:', actionType);
      console.log('📋 Parameters:', JSON.stringify(params, null, 2));
      
      // Use Playwright methods via CDP connection with enhanced error handling
      switch (actionType) {
        case 'navigate':
          const url = params.url || action.url;
          if (!url) throw new Error('No URL provided for navigation');
          
          console.log('🌐 Navigating to:', url);
          await this.playwrightPage.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
          console.log('✅ Navigation completed');
          return { success: true, result: { url } };
          
        case 'click':
          const selector = params.selector || action.selector;
          if (!selector) throw new Error('No selector provided for click action');
          
          console.log('👆 Clicking element:', selector);
          
          // Smart element detection with fallback strategies
          const clickResult = await this.smartClick(selector);
          return { success: true, result: clickResult };
          
        case 'type':
          const typeSelector = params.selector || action.selector;
          const text = params.text || action.text;
          if (!typeSelector || !text) throw new Error('Missing selector or text for type action');
          
          console.log('⌨️ Typing into element:', typeSelector, 'Text:', text);
          
          // Smart typing with fallback strategies
          const typeResult = await this.smartType(typeSelector, text);
          return { success: true, result: { ...typeResult, text } };
          
        case 'screenshot':
          console.log('📸 Taking screenshot');
          const screenshot = await this.playwrightPage.screenshot({ 
            encoding: 'base64',
            fullPage: true,
            timeout: 10000
          });
          console.log('✅ Screenshot completed');
          return { success: true, result: { screenshot } };
          
        case 'scroll':
          const direction = params.direction || action.direction || 'down';
          const amount = params.amount || action.amount || 500;
          const scrollAmount = direction === 'up' ? -amount : amount;
          
          console.log('📜 Scrolling:', direction, 'Amount:', amount);
          await this.playwrightPage.evaluate((pixels: number) => {
            window.scrollBy(0, pixels);
          }, scrollAmount);
          
          // Wait a bit for content to load
          await this.playwrightPage.waitForTimeout(1000);
          console.log('✅ Scroll completed');
          return { success: true, result: { direction, amount } };
          
        case 'extract':
          const extractSelector = params.selector || action.selector || 'body';
          console.log('📄 Extracting text from:', extractSelector);
          
          await this.playwrightPage.waitForSelector(extractSelector, { timeout: 5000 });
          const extractedText = await this.playwrightPage.textContent(extractSelector);
          console.log('✅ Text extraction completed, length:', extractedText?.length || 0);
          return { success: true, result: { text: extractedText } };
          
        case 'wait':
          const waitSelector = params.selector || action.selector;
          const waitTimeout = params.timeout || action.timeout || 10000;
          
          console.log('⏳ Smart waiting...');
          const waitResult = await this.smartWait(waitSelector, waitTimeout);
          console.log('✅ Wait completed');
          return { success: true, result: waitResult };

        case 'analyze':
        case 'analyze_page':
          console.log('🔍 Analyzing page...');
          const analysis = await this.analyzePage();
          return { success: true, result: analysis };

        case 'youtube_search':
          const searchQuery = params.query || action.query;
          if (!searchQuery) throw new Error('No search query provided');
          
          console.log('🔍 YouTube search for:', searchQuery);
          
          // Navigate to YouTube if not already there
          const currentUrl = await this.playwrightPage.url();
          if (!currentUrl.includes('youtube.com')) {
            await this.playwrightPage.goto('https://www.youtube.com', { waitUntil: 'networkidle' });
          }
          
          // Multiple selector strategies for YouTube search
          const searchSelectors = [
            'input[name="search_query"]',
            'input#search',
            'input[placeholder*="Search"]',
            'ytd-searchbox input',
            '#search-input input'
          ];
          
          let searchInput = null;
          for (const selector of searchSelectors) {
            try {
              await this.playwrightPage.waitForSelector(selector, { timeout: 3000 });
              searchInput = selector;
              break;
            } catch (e) {
              continue;
            }
          }
          
          if (!searchInput) throw new Error('Could not find YouTube search input');
          
          // Clear and type search query
          await this.playwrightPage.fill(searchInput, searchQuery);
          await this.playwrightPage.press(searchInput, 'Enter');
          
          // Wait for search results
          await this.playwrightPage.waitForSelector('ytd-video-renderer, .ytd-item-section-renderer', { timeout: 10000 });
          console.log('✅ YouTube search completed');
          return { success: true, result: { query: searchQuery, searchInput } };

        case 'youtube_click_video':
          const videoIndex = params.index || action.index || 1;
          console.log('🎥 Clicking YouTube video at index:', videoIndex);
          
          // Multiple selector strategies for YouTube videos
          const videoSelectors = [
            `ytd-video-renderer:nth-child(${videoIndex}) a#video-title`,
            `ytd-video-renderer:nth-child(${videoIndex}) h3 a`,
            `#contents ytd-video-renderer:nth-child(${videoIndex}) a`,
            `.ytd-item-section-renderer ytd-video-renderer:nth-child(${videoIndex}) a`
          ];
          
          let videoElement = null;
          for (const selector of videoSelectors) {
            try {
              await this.playwrightPage.waitForSelector(selector, { timeout: 3000 });
              videoElement = selector;
              break;
            } catch (e) {
              continue;
            }
          }
          
          if (!videoElement) throw new Error(`Could not find video at index ${videoIndex}`);
          
          await this.playwrightPage.click(videoElement);
          
          // Wait for video page to load
          await this.playwrightPage.waitForSelector('video', { timeout: 15000 });
          console.log('✅ Video clicked and loaded');
          return { success: true, result: { videoIndex, selector: videoElement } };

        case 'youtube_play_pause':
          console.log('⏯️ YouTube play/pause');
          
          // Multiple strategies for play/pause
          const playPauseSelectors = [
            'video',
            '.ytp-play-button',
            'button[aria-label*="Play"]',
            'button[aria-label*="Pause"]'
          ];
          
          let playPauseElement = null;
          for (const selector of playPauseSelectors) {
            try {
              await this.playwrightPage.waitForSelector(selector, { timeout: 3000 });
              if (selector === 'video') {
                // Click on video itself
                await this.playwrightPage.click(selector);
              } else {
                // Click on play/pause button
                await this.playwrightPage.click(selector);
              }
              playPauseElement = selector;
              break;
            } catch (e) {
              continue;
            }
          }
          
          if (!playPauseElement) throw new Error('Could not find play/pause control');
          
          console.log('✅ Play/pause action completed');
          return { success: true, result: { selector: playPauseElement } };

        case 'youtube_subscribe':
          console.log('🔔 YouTube subscribe');
          
          // Multiple selector strategies for subscribe button
          const subscribeSelectors = [
            'button[aria-label*="Subscribe"]',
            '#subscribe-button button',
            'ytd-subscribe-button-renderer button',
            'button:has-text("Subscribe")',
            'paper-button:has-text("Subscribe")'
          ];
          
          let subscribeButton = null;
          for (const selector of subscribeSelectors) {
            try {
              await this.playwrightPage.waitForSelector(selector, { timeout: 3000 });
              subscribeButton = selector;
              break;
            } catch (e) {
              continue;
            }
          }
          
          if (!subscribeButton) throw new Error('Could not find subscribe button');
          
          await this.playwrightPage.click(subscribeButton);
          console.log('✅ Subscribe action completed');
          return { success: true, result: { selector: subscribeButton } };
          
        case 'unknown':
          // Handle unknown actions by trying to parse the original input
          const originalInput = params.originalInput || action.originalInput;
          if (originalInput && originalInput.toLowerCase().includes('search')) {
            // Default to navigate to Google search
            const searchQuery = originalInput.replace(/search for|search/gi, '').replace(/"/g, '').trim();
            const searchUrl = `https://www.google.com/search?q=${encodeURIComponent(searchQuery)}`;
            console.log('🔍 Fallback: Searching Google for:', searchQuery);
            await this.playwrightPage.goto(searchUrl, { waitUntil: 'networkidle' });
            return { success: true, result: { url: searchUrl, query: searchQuery } };
          }
          return { success: false, error: `Unable to process action: ${originalInput || 'unknown command'}` };
          
        default:
          throw new Error(`Unknown action type: ${actionType}`);
      }
    } catch (error: any) {
      console.error('❌ Action execution failed:', error);
      
      // Enhanced error reporting
      const errorDetails = {
        message: error.message,
        action: action,
        pageUrl: await this.playwrightPage?.url?.() || 'unknown',
        timestamp: new Date().toISOString()
      };
      
      console.error('📊 Error details:', JSON.stringify(errorDetails, null, 2));
      return { success: false, error: error.message || 'Unknown error', details: errorDetails };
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
