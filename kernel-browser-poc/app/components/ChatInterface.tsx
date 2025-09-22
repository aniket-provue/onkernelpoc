'use client';

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { PaperPlaneIcon, ReloadIcon } from '@radix-ui/react-icons';
import { ScrollArea } from '@radix-ui/react-scroll-area';
import ReactMarkdown from 'react-markdown';
import toast from 'react-hot-toast';

interface Message {
  id: string;
  type: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  action?: any;
}

export default function ChatInterface({ onCommand }: { onCommand: (command: string) => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [suggestions] = useState([
    'Go to google.com and search for AI news',
    'Go to YouTube and search for cooking tutorials',
    'Search for latest tech news and take a screenshot',
    'Go to google.com',
    'Take a screenshot',
    'Analyze this page'
  ]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async () => {
    if (!input.trim() || isProcessing) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      type: 'user',
      content: input,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsProcessing(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: input })
      });

      const data = await response.json();

      const assistantMessage: Message = {
        id: (Date.now() + 1).toString(),
        type: 'assistant',
        content: data.response || 'Action completed successfully',
        timestamp: new Date(),
        action: data.actions || data.action // Handle both single actions and sequences
      };

      setMessages(prev => [...prev, assistantMessage]);
      
      // Handle both single actions and action sequences
      if (data.actions) {
        // For action sequences, we don't need to call onCommand since they're already executed
        console.log(`✅ Action sequence completed: ${data.actions.length} actions`);
      } else if (data.action) {
        onCommand(JSON.stringify(data.action));
      }
    } catch (error) {
      toast.error('Failed to process command');
      console.error(error);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-gray-900 text-white">
      {/* Header */}
      <div className="p-4 bg-gray-800 border-b border-gray-700">
        <h2 className="text-xl font-bold bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
          Browser Control Assistant
        </h2>
        <p className="text-xs text-gray-400 mt-1">Natural language browser automation</p>
      </div>

      {/* Suggestions */}
      <div className="p-4 bg-gray-800/50">
        <p className="text-xs text-gray-400 mb-2">Try these commands:</p>
        <div className="flex flex-wrap gap-2">
          {suggestions.map((suggestion, idx) => (
            <motion.button
              key={idx}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => setInput(suggestion)}
              className="px-3 py-1 bg-gray-700 hover:bg-gray-600 rounded-full text-xs transition-colors"
            >
              {suggestion}
            </motion.button>
          ))}
        </div>
      </div>

      {/* Messages */}
      <ScrollArea className="flex-1 p-4 overflow-y-auto">
        <AnimatePresence>
          {messages.map((message) => (
            <motion.div
              key={message.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className={`mb-4 ${message.type === 'user' ? 'text-right' : ''}`}
            >
              <div className={`inline-block max-w-[80%] p-3 rounded-lg ${
                message.type === 'user' 
                  ? 'bg-blue-600 text-white' 
                  : message.type === 'system'
                  ? 'bg-yellow-600/20 text-yellow-300'
                  : 'bg-gray-700 text-gray-100'
              }`}>
                <div className="prose prose-sm prose-invert">
                  <ReactMarkdown>{message.content}</ReactMarkdown>
                </div>
                <p className="text-xs opacity-50 mt-1">
                  {message.timestamp.toLocaleTimeString()}
                </p>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        <div ref={scrollRef} />
      </ScrollArea>

      {/* Input */}
      <div className="p-4 bg-gray-800 border-t border-gray-700">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
            placeholder="Type your command..."
            disabled={isProcessing}
            className="flex-1 px-4 py-2 bg-gray-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
          />
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={sendMessage}
            disabled={isProcessing}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors disabled:opacity-50"
          >
            {isProcessing ? <ReloadIcon className="animate-spin" /> : <PaperPlaneIcon />}
          </motion.button>
        </div>
      </div>
    </div>
  );
}
