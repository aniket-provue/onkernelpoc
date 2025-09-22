import { NextRequest, NextResponse } from 'next/server';
import { KernelClient } from '@/app/lib/kernel-client';
import { BrowserAgent } from '@/app/lib/browser-agent';
import { SessionManager } from '@/app/lib/session-manager';

const kernelClient = new KernelClient();
const sessionManager = new SessionManager();

export async function POST(request: NextRequest) {
  try {
    // Better error handling for JSON parsing
    let requestBody;
    try {
      requestBody = await request.json();
    } catch (jsonError) {
      console.error('❌ Failed to parse request JSON:', jsonError);
      return NextResponse.json({
        success: false,
        error: 'Invalid JSON in request body'
      }, { status: 400 });
    }
    
    const { action, sessionId } = requestBody;
    
    // Initialize session manager
    await sessionManager.init();
    
    // Check if we already have an active session
    const currentSession = kernelClient.getSessionInfo();
    console.log('🔍 Current session status:', {
      sessionId: currentSession.sessionId,
      isActive: currentSession.isActive,
      hasLiveViewUrl: !!currentSession.liveViewUrl,
      requestedSessionId: sessionId
    });
    
    let sessionInfo = currentSession;
    
    // Only create/restore session if we don't have an active one or if a specific sessionId is requested
    if (!currentSession.isActive || (sessionId && sessionId !== currentSession.sessionId)) {
      console.log('🔄 Creating/restoring session. Current active:', currentSession.isActive, 'Requested:', sessionId);
      sessionInfo = await kernelClient.createOrRestoreSession(sessionId);
      
      // Save session info
      if (sessionInfo.sessionId) {
        await sessionManager.saveSession(sessionInfo.sessionId, sessionInfo);
      }
    } else {
      console.log('✅ Reusing existing session:', currentSession.sessionId);
    }
    
    // Execute action if provided using SDK's built-in methods
    let result = null;
    if (action) {
      console.log('Received action:', JSON.stringify(action, null, 2));
      result = await kernelClient.executeAction(action);
    }
    
    console.log('✅ Browser session ready:', {
      sessionId: sessionInfo.sessionId,
      liveViewUrl: sessionInfo.liveViewUrl,
      hasResult: !!result,
      wasReused: currentSession.isActive && (!sessionId || sessionId === currentSession.sessionId)
    });

    return NextResponse.json({
      success: true,
      sessionInfo,
      result
    });
  } catch (error: any) {
    console.error('Browser API error:', error);
    return NextResponse.json({
      success: false,
      error: error.message
    }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    await sessionManager.init();
    const sessions = await sessionManager.listSessions();
    const currentSession = kernelClient.getSessionInfo();
    
    return NextResponse.json({
      sessions,
      currentSession
    });
  } catch (error: any) {
    return NextResponse.json({
      success: false,
      error: error.message
    }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const action = url.searchParams.get('action');
    
    if (action === 'cleanup') {
      await kernelClient.cleanupOldSessions();
      return NextResponse.json({ success: true, message: 'Old sessions cleaned up' });
    }
    
    const sessionId = url.searchParams.get('sessionId');
    if (sessionId) {
      await kernelClient.deleteSession(sessionId);
      return NextResponse.json({ success: true, message: `Session ${sessionId} deleted` });
    }
    
    return NextResponse.json({ success: false, error: 'No action or sessionId specified' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({
      success: false,
      error: error.message
    }, { status: 500 });
  }
}
