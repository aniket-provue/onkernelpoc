import { NextRequest, NextResponse } from 'next/server';
import { AIProcessor } from '@/app/lib/ai-processor';

const aiProcessor = new AIProcessor();

export async function POST(request: NextRequest) {
  try {
    const { message } = await request.json();
    
    // Process the natural language command
    const action = await aiProcessor.processCommand(message);
    
    // Prepare response message
    let response = '';
    switch (action.action) {
      case 'navigate':
        response = `Navigating to ${action.parameters.url}...`;
        break;
      case 'click':
        response = `Clicking on element: ${action.parameters.selector}`;
        break;
      case 'type':
        response = `Typing text into ${action.parameters.selector}`;
        break;
      case 'screenshot':
        response = 'Taking a screenshot...';
        break;
      case 'scroll':
        response = `Scrolling ${action.parameters.direction}...`;
        break;
      case 'extract':
        response = 'Extracting text from the page...';
        break;
      default:
        response = 'I\'ll try to execute that command...';
    }
    
    // Send action to browser with consistent session ID
    const browserResponse = await fetch(`${process.env.NEXT_PUBLIC_WEBSOCKET_URL || 'http://localhost:3000'}/api/browser`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: 'kernel-browser-poc-main-session', // Use the same persistent session ID
        action: {
          type: action.action,
          ...action.parameters
        }
      })
    });
    
    const browserData = await browserResponse.json();
    
    if (browserData.success) {
      response += '\n✅ Action completed successfully!';
      if (browserData.result?.text) {
        response += `\n\nExtracted text: ${browserData.result.text.substring(0, 200)}...`;
      }
    } else {
      response += `\n❌ Action failed: ${browserData.error}`;
    }
    
    return NextResponse.json({
      response,
      action,
      browserResult: browserData
    });
  } catch (error: any) {
    console.error('Chat API error:', error);
    return NextResponse.json({
      response: 'Sorry, I encountered an error processing your command.',
      error: error.message
    }, { status: 500 });
  }
}

