'use client';

import { useState, useEffect } from 'react';
import ChatInterface from './components/ChatInterface';
import BrowserView from './components/BrowserView';
import { motion } from 'framer-motion';
import toast, { Toaster } from 'react-hot-toast';

export default function Home() {
  const [sessionInfo, setSessionInfo] = useState<any>(null);
  const [isInitializing, setIsInitializing] = useState(true);

  useEffect(() => {
    initializeBrowser();
  }, []);

  const initializeBrowser = async () => {
    try {
      setIsInitializing(true);
      
      // Check for existing sessions
      const sessionsResponse = await fetch('/api/browser');
      const sessionsData = await sessionsResponse.json();
      
      let sessionId = null;
      if (sessionsData.sessions && sessionsData.sessions.length > 0) {
        sessionId = sessionsData.sessions[0];
        toast.success(`Restored session: ${sessionId.substring(0, 8)}...`);
      }
      
      // Initialize browser with persistent session ID
      const response = await fetch('/api/browser', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: 'kernel-browser-poc-main-session' // Use consistent persistent session ID
        })
      });
      
      const data = await response.json();
      
      if (data.success) {
        setSessionInfo(data.sessionInfo);
        toast.success('Browser session ready!');
      } else {
        throw new Error(data.error);
      }
    } catch (error: any) {
      console.error('Failed to initialize browser:', error);
      toast.error('Failed to initialize browser session');
    } finally {
      setIsInitializing(false);
    }
  };

  const handleCommand = async (command: string) => {
    try {
      const action = JSON.parse(command);
      const response = await fetch('/api/browser', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action
          // Don't send sessionId - let the server reuse the existing session
        })
      });
      
      const data = await response.json();
      if (!data.success) {
        toast.error(`Action failed: ${data.error}`);
      }
    } catch (error) {
      console.error('Command execution failed:', error);
      toast.error('Failed to execute command');
    }
  };

  if (isInitializing) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-900">
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center"
        >
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
            className="w-20 h-20 border-4 border-blue-500 border-t-transparent rounded-full mx-auto mb-4"
          />
          <h1 className="text-2xl font-bold text-white mb-2">Kernel Browser POC</h1>
          <p className="text-gray-400">Initializing cloud browser session...</p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-gray-900">
      <Toaster position="top-center" />
      
      {/* Chat Interface - Left Side */}
      <motion.div
        initial={{ x: -100, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ delay: 0.2 }}
        className="w-1/2 border-r border-gray-700"
      >
        <ChatInterface onCommand={handleCommand} />
      </motion.div>

      {/* Browser View - Right Side */}
      <motion.div
        initial={{ x: 100, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ delay: 0.3 }}
        className="w-1/2"
      >
        <BrowserView
          liveViewUrl={sessionInfo?.liveViewUrl}
          sessionId={sessionInfo?.sessionId}
          onReload={initializeBrowser}
        />
      </motion.div>
    </div>
  );
}