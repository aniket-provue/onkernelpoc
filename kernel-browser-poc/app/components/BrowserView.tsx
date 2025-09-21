'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { ReloadIcon, ExternalLinkIcon } from '@radix-ui/react-icons';
import toast from 'react-hot-toast';

interface BrowserViewProps {
  liveViewUrl: string | null;
  sessionId: string | null;
  onReload: () => void;
}

export default function BrowserView({ liveViewUrl, sessionId, onReload }: BrowserViewProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (liveViewUrl) {
      setIsLoading(true);
      setError(null);
      // Give iframe time to load
      const timer = setTimeout(() => setIsLoading(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [liveViewUrl]);

  if (!liveViewUrl) {
    return (
      <div className="flex items-center justify-center h-full bg-gray-900 text-white">
        <div className="text-center">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
            className="w-16 h-16 border-4 border-blue-500 border-t-transparent rounded-full mx-auto mb-4"
          />
          <p className="text-lg">Initializing browser session...</p>
          {sessionId && (
            <p className="text-sm text-gray-400 mt-2">Session: {sessionId}</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-gray-900">
      {/* Browser Header */}
      <div className="p-3 bg-gray-800 border-b border-gray-700 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            <div className="w-3 h-3 bg-red-500 rounded-full" />
            <div className="w-3 h-3 bg-yellow-500 rounded-full" />
            <div className="w-3 h-3 bg-green-500 rounded-full" />
          </div>
          <span className="text-xs text-gray-400 ml-2">
            Live Browser • {sessionId?.substring(0, 8)}...
          </span>
        </div>
        
        <div className="flex gap-2">
          <button
            onClick={onReload}
            className="p-1.5 hover:bg-gray-700 rounded transition-colors"
            title="Reload browser"
          >
            <ReloadIcon className="w-4 h-4 text-gray-400" />
          </button>
          
          <a
            href={liveViewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="p-1.5 hover:bg-gray-700 rounded transition-colors"
            title="Open in new tab"
          >
            <ExternalLinkIcon className="w-4 h-4 text-gray-400" />
          </a>
        </div>
      </div>

      {/* Browser Content */}
      <div className="flex-1 relative">
        {isLoading && (
          <div className="absolute inset-0 bg-gray-900 flex items-center justify-center z-10">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
              className="w-8 h-8 border-3 border-blue-500 border-t-transparent rounded-full"
            />
          </div>
        )}
        
        {error ? (
          <div className="flex items-center justify-center h-full text-red-400 p-4">
            <div className="text-center">
              <p className="text-lg mb-2">Failed to load browser view</p>
              <p className="text-sm opacity-75">{error}</p>
              <button
                onClick={onReload}
                className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
              >
                Retry
              </button>
            </div>
          </div>
        ) : (
          <iframe
            src={liveViewUrl}
            className="w-full h-full bg-white"
            onLoad={() => setIsLoading(false)}
            onError={() => {
              setError('Failed to connect to browser stream');
              toast.error('Browser connection failed');
            }}
            allow="autoplay; camera; microphone; fullscreen"
            sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
          />
        )}
      </div>
    </div>
  );
}

