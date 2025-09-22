import { NextRequest, NextResponse } from 'next/server';
import { AIProcessor } from '@/app/lib/ai-processor';
import { KernelClient } from '@/app/lib/kernel-client';
import { SessionManager } from '@/app/lib/session-manager';

const aiProcessor = new AIProcessor();
const kernelClient = new KernelClient();
const sessionManager = new SessionManager();

export async function POST(request: NextRequest) {
  try {
    const { message } = await request.json();
    
    // Process the natural language command
    const actionResult = await aiProcessor.processCommand(message);
    
    // Handle both single actions and action sequences
    const actions = actionResult.actions || [actionResult];
    const isSequence = actionResult.actions && actionResult.actions.length > 1;
    
    console.log(`🎯 Processing ${isSequence ? 'sequence of ' + actions.length + ' actions' : 'single action'}`);
    
    // Prepare response message
    let response = '';
    if (isSequence) {
      response = `Executing sequence of ${actions.length} actions:\n`;
      actions.forEach((action: any, index: number) => {
        const actionDesc = getActionDescription(action);
        response += `${index + 1}. ${actionDesc}\n`;
      });
    } else {
      response = getActionDescription(actions[0]);
    }
    
    function getActionDescription(action: any): string {
      switch (action.action) {
        case 'navigate':
          return `Navigating to ${action.parameters?.url || 'unknown URL'}`;
        case 'click':
          return `Clicking on element: ${action.parameters?.selector || 'unknown element'}`;
        case 'type':
          return `Typing "${action.parameters?.text || 'text'}" into ${action.parameters?.selector || 'input field'}`;
        case 'screenshot':
          return 'Taking a screenshot';
        case 'scroll':
          return `Scrolling ${action.parameters?.direction || 'down'}`;
        case 'extract':
          return 'Extracting text from the page';
        case 'youtube_search':
          return `Searching YouTube for "${action.parameters?.query || 'unknown'}"`;
        case 'youtube_click_video':
          return `Clicking video #${action.parameters?.index || 1}`;
        case 'wait':
          return `Waiting ${action.parameters?.timeout || 5000}ms`;
        case 'analyze':
          return 'Analyzing page content';
        default:
          return `Executing ${action.action || 'unknown'} action`;
      }
    }
    
    // Execute actions (single or sequence) directly to avoid internal API call issues
    let browserData;
    try {
      console.log('🎬 Executing actions directly:', JSON.stringify(actions, null, 2));
      
      // Initialize session manager
      await sessionManager.init();
      
      // Check if we already have an active session
      const currentSession = kernelClient.getSessionInfo();
      console.log('🔍 Current session status:', {
        sessionId: currentSession.sessionId,
        isActive: currentSession.isActive,
        hasLiveViewUrl: !!currentSession.liveViewUrl
      });
      
      let sessionInfo = currentSession;
      
      // Only create/restore session if we don't have an active one
      if (!currentSession.isActive) {
        console.log('🔄 Creating/restoring session for direct execution');
        sessionInfo = await kernelClient.createOrRestoreSession('kernel-browser-poc-main-session');
        
        // Save session info
        if (sessionInfo.sessionId) {
          await sessionManager.saveSession(sessionInfo.sessionId, sessionInfo);
        }
      } else {
        console.log('✅ Reusing existing session for direct execution');
      }
      
      // Execute actions sequentially
      const results = [];
      for (let i = 0; i < actions.length; i++) {
        const action = actions[i];
        console.log(`🎯 Executing action ${i + 1}/${actions.length}:`, action.action);
        
        try {
          const result = await kernelClient.executeAction(action);
          results.push(result);
          
          // Add small delay between actions to ensure stability
          if (i < actions.length - 1) {
            console.log('⏳ Waiting 1s before next action...');
            await new Promise(resolve => setTimeout(resolve, 1000));
          }
        } catch (actionError: any) {
          console.error(`❌ Action ${i + 1} failed:`, actionError);
          results.push({ success: false, error: actionError.message || String(actionError) });
          
          // Continue with remaining actions even if one fails
          continue;
        }
      }
      
      // Determine overall success
      const successfulActions = results.filter(r => r.success !== false).length;
      const overallSuccess = successfulActions > 0;
      
      browserData = {
        success: overallSuccess,
        sessionInfo,
        results,
        summary: {
          total: actions.length,
          successful: successfulActions,
          failed: actions.length - successfulActions
        }
      };
      
    } catch (directError) {
      console.error('❌ Direct execution failed, falling back to API call:', directError);
      
      // Fallback to API call if direct execution fails
      try {
        const protocol = process.env.NODE_ENV === 'production' ? 'https' : 'http';
        const host = request.headers.get('host') || 'localhost:3001';
        const baseUrl = `${protocol}://${host}`;
        
        console.log('🌐 Making fallback API call to:', `${baseUrl}/api/browser`);
        
        const browserResponse = await fetch(`${baseUrl}/api/browser`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'User-Agent': 'Internal-API-Call'
          },
          body: JSON.stringify({
            sessionId: 'kernel-browser-poc-main-session',
            action: actions[0] // Fallback only executes first action
          }),
          signal: AbortSignal.timeout(30000)
        });
        
        if (!browserResponse.ok) {
          throw new Error(`Browser API returned ${browserResponse.status}: ${browserResponse.statusText}`);
        }
        browserData = await browserResponse.json();
        
      } catch (fallbackError: any) {
        console.error('❌ Both direct execution and API fallback failed:', fallbackError);
        return NextResponse.json({
          response: `❌ Failed to execute action: ${fallbackError.message || String(fallbackError)}`,
          error: fallbackError.message || String(fallbackError)
        }, { status: 500 });
      }
    }
    
    if (browserData.success) {
      if (isSequence) {
        response += `\n✅ Sequence completed! ${browserData.summary.successful}/${browserData.summary.total} actions successful`;
        if (browserData.summary.failed > 0) {
          response += ` (${browserData.summary.failed} failed)`;
        }
        
        // Show results from last action if it has text
        const lastResult = browserData.results[browserData.results.length - 1];
        if (lastResult?.result?.text) {
          response += `\n\nExtracted text: ${lastResult.result.text.substring(0, 200)}...`;
        }
      } else {
        response += '\n✅ Action completed successfully!';
        if (browserData.results?.[0]?.result?.text) {
          response += `\n\nExtracted text: ${browserData.results[0].result.text.substring(0, 200)}...`;
        }
      }
    } else {
      if (isSequence) {
        response += `\n❌ Sequence failed: ${browserData.summary.failed}/${browserData.summary.total} actions failed`;
      } else {
        response += `\n❌ Action failed: ${browserData.error || 'Unknown error'}`;
      }
    }
    
    return NextResponse.json({
      response,
      actions: actions,
      isSequence: isSequence,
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

