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

CRITICAL RULES:
1. ONLY return ONE SINGLE action - never arrays or multiple actions
2. ONLY return valid JSON - no explanations, no text, no markdown
3. Always use the exact format: {"action": "...", "parameters": {...}}
4. If the user asks for complex tasks, break it down to just the FIRST step
5. If unsure, default to navigate action

Examples:
Input: "go to google.com" → {"action": "navigate", "parameters": {"url": "https://google.com"}}
Input: "search for AI news on YouTube" → {"action": "navigate", "parameters": {"url": "https://youtube.com"}}
Input: "click the login button" → {"action": "click", "parameters": {"selector": "button[type='submit'], .login-btn, #login"}}
Input: "take a screenshot" → {"action": "screenshot", "parameters": {}}`;

    try {
      if (this.anthropic) {
        const response = await this.anthropic.messages.create({
          model: 'claude-3-5-sonnet-20241022',
          max_tokens: 150,
          messages: [
            { role: 'user', content: `${systemPrompt}\n\nConvert this command to JSON: "${userInput}"` }
          ],
        });
        
        const content = response.content[0];
        if (content.type === 'text') {
          let text = content.text.trim();
          
          // Remove markdown code blocks if present
          text = text.replace(/```json\s*|\s*```/g, '');
          text = text.replace(/```\s*|\s*```/g, '');
          
          // Try to extract JSON from the response
          const jsonMatch = text.match(/\{[\s\S]*?\}/);
          if (jsonMatch) {
            try {
              return JSON.parse(jsonMatch[0]);
            } catch (parseError) {
              console.warn('Failed to parse extracted JSON:', jsonMatch[0]);
            }
          }
          
          // If no braces found, try parsing the whole text
          try {
            return JSON.parse(text);
          } catch (parseError) {
            console.warn('Failed to parse full text as JSON:', text);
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
