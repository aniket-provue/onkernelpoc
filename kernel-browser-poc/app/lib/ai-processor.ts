import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';

export class AIProcessor {
  private openai: OpenAI | null = null;
  private anthropic: Anthropic | null = null;

  constructor() {
    if (process.env.OPENAI_API_KEY) {
      this.openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    }
    if (process.env.ANTHROPIC_API_KEY) {
      this.anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    }
  }

  async processCommand(userInput: string): Promise<any> {
    const systemPrompt = `You are a browser automation JSON converter. Your ONLY job is to convert natural language to JSON.

AVAILABLE ACTIONS:
- navigate: { "action": "navigate", "parameters": { "url": "https://example.com" } }
- click: { "action": "click", "parameters": { "selector": "#button" } }
- type: { "action": "type", "parameters": { "selector": "#input", "text": "hello" } }
- screenshot: { "action": "screenshot", "parameters": {} }
- extract: { "action": "extract", "parameters": { "selector": "body" } }
- scroll: { "action": "scroll", "parameters": { "direction": "down", "amount": 100 } }
- wait: { "action": "wait", "parameters": { "selector": "#element", "timeout": 5000 } }
- analyze: { "action": "analyze", "parameters": {} }
- youtube_search: { "action": "youtube_search", "parameters": { "query": "search term" } }
- youtube_click_video: { "action": "youtube_click_video", "parameters": { "index": 1 } }
- youtube_play_pause: { "action": "youtube_play_pause", "parameters": {} }
- youtube_subscribe: { "action": "youtube_subscribe", "parameters": {} }

CRITICAL RULES:
1. For SINGLE actions, return: {"action": "...", "parameters": {...}}
2. For MULTIPLE actions, return: {"actions": [{"action": "...", "parameters": {...}}, {"action": "...", "parameters": {...}}]}
3. ONLY return valid JSON - no explanations, no text, no markdown
4. Break complex tasks into logical sequence of actions
5. If unsure, default to navigate action
6. Maximum 5 actions per sequence to avoid overwhelming the system

SINGLE ACTION Examples:
Input: "go to google.com" → {"action": "navigate", "parameters": {"url": "https://google.com"}}
Input: "take a screenshot" → {"action": "screenshot", "parameters": {}}
Input: "click the login button" → {"action": "click", "parameters": {"selector": "button[type='submit'], .login-btn, #login"}}

MULTIPLE ACTION Examples:
Input: "go to google.com and search for AI news" → {"actions": [{"action": "navigate", "parameters": {"url": "https://google.com"}}, {"action": "type", "parameters": {"selector": "input[name='q']", "text": "AI news"}}, {"action": "click", "parameters": {"selector": "input[type='submit']"}}]}
Input: "go to youtube and search for cooking tutorials" → {"actions": [{"action": "navigate", "parameters": {"url": "https://youtube.com"}}, {"action": "youtube_search", "parameters": {"query": "cooking tutorials"}}]}
Input: "search for AI news on YouTube and click first video" → {"actions": [{"action": "youtube_search", "parameters": {"query": "AI news"}}, {"action": "youtube_click_video", "parameters": {"index": 1}}]}
Input: "go to google, search for latest AI news, and take screenshot" → {"actions": [{"action": "navigate", "parameters": {"url": "https://google.com"}}, {"action": "type", "parameters": {"selector": "input[name='q']", "text": "latest AI news"}}, {"action": "click", "parameters": {"selector": "input[type='submit']"}}, {"action": "wait", "parameters": {"timeout": 3000}}, {"action": "screenshot", "parameters": {}}]}`;

    try {
      if (this.anthropic) {
        const response = await this.anthropic.messages.create({
          model: 'claude-3-5-sonnet-20241022', // Latest Claude 3.5 Sonnet (Claude 4 not yet available)
          max_tokens: 200, // Increased to prevent truncation
          messages: [
            { role: 'user', content: `${systemPrompt}\n\nConvert this command to JSON: "${userInput}"` }
          ],
        });
        
        const content = response.content[0];
        if (content.type === 'text') {
          let text = content.text.trim();
          console.log('🤖 Raw AI response:', text);
          
          // Remove markdown code blocks if present
          text = text.replace(/```json\s*|\s*```/g, '');
          text = text.replace(/```\s*|\s*```/g, '');
          
          // Improved JSON extraction - find complete JSON objects (including arrays)
          const jsonMatches = text.match(/\{[\s\S]*?\}(?=\s*$)/g) || [text];
          if (jsonMatches && jsonMatches.length > 0) {
            // Try each potential JSON match
            for (const match of jsonMatches) {
              try {
                const parsed = JSON.parse(match);
                console.log('✅ Successfully parsed JSON:', parsed);
                
                // Validate the structure
                if (parsed.action || parsed.actions) {
                  return parsed;
                } else {
                  console.warn('⚠️ Parsed JSON missing required action/actions field:', parsed);
                  continue;
                }
              } catch (parseError) {
                console.warn('❌ Failed to parse JSON match:', match, parseError);
                continue;
              }
            }
          }
          
          // Fallback: try to fix common JSON issues
          let fixedText = text;
          
          // Fix incomplete JSON by adding missing closing braces
          const openBraces = (fixedText.match(/\{/g) || []).length;
          const closeBraces = (fixedText.match(/\}/g) || []).length;
          if (openBraces > closeBraces) {
            fixedText += '}';
            console.log('🔧 Fixed incomplete JSON by adding closing brace');
          }
          
          // Try parsing the fixed text
          try {
            const parsed = JSON.parse(fixedText);
            console.log('✅ Successfully parsed fixed JSON:', parsed);
            return parsed;
          } catch (parseError) {
            console.warn('❌ Failed to parse fixed JSON:', fixedText, parseError);
            // Return a fallback action
            return { action: 'unknown', parameters: { originalInput: userInput } };
          }
        }
      } else if (this.openai) {
        const response = await this.openai.chat.completions.create({
          model: 'gpt-4',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userInput }
          ],
          response_format: { type: 'json_object' }
        });
        
        return JSON.parse(response.choices[0].message.content!);
      }
      
      // Fallback to regex-based processing
      return this.fallbackProcessor(userInput);
    } catch (error) {
      console.error('AI processing failed:', error);
      return this.fallbackProcessor(userInput);
    }
  }

  private fallbackProcessor(input: string): any {
    const lower = input.toLowerCase();
    
    if (lower.includes('go to') || lower.includes('navigate') || lower.includes('open')) {
      const urlMatch = input.match(/(?:https?:\/\/)?(?:www\.)?[-a-zA-Z0-9@:%._\+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b(?:[-a-zA-Z0-9()@:%_\+.~#?&\/=]*)/);
      if (urlMatch) {
        return { action: 'navigate', parameters: { url: urlMatch[0] } };
      }
    }
    
    if (lower.includes('click')) {
      return { action: 'click', parameters: { selector: 'button, a' } };
    }
    
    if (lower.includes('type') || lower.includes('write') || lower.includes('fill')) {
      return { action: 'type', parameters: { selector: 'input, textarea', text: input.split('"')[1] || '' } };
    }
    
    if (lower.includes('screenshot')) {
      return { action: 'screenshot', parameters: {} };
    }
    
    if (lower.includes('scroll')) {
      return { action: 'scroll', parameters: { direction: lower.includes('up') ? 'up' : 'down' } };
    }
    
    return { action: 'unknown', parameters: { originalInput: input } };
  }
}
