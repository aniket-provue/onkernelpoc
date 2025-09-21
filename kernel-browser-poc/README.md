# Kernel Browser POC

A complete TypeScript-based web application that provides a chat interface for controlling a cloud browser via Kernel.com's API. The app features a split-screen interface with chat on the left and live browser view on the right.

## Features

- **Natural Language Browser Control**: Chat interface that converts natural language commands to browser actions
- **Real-time Browser View**: Live browser display using Kernel's Live View URL in iframe
- **Session Persistence**: Automatically saves and restores browser sessions across requests
- **Comprehensive Browser Actions**: Support for navigation, clicking, typing, scrolling, screenshots, text extraction, and custom scripts
- **AI-Powered Command Processing**: Uses OpenAI/Anthropic APIs for intelligent command interpretation
- **Beautiful UI**: Dark theme with smooth animations using Tailwind CSS and Framer Motion
- **Error Handling**: Comprehensive error handling with user-friendly toast notifications

## Tech Stack

- **Frontend**: Next.js 14+ with App Router, TypeScript, Tailwind CSS
- **Animations**: Framer Motion
- **UI Components**: Radix UI primitives
- **Browser Automation**: Kernel SDK (@onkernel/sdk), Playwright
- **AI Processing**: OpenAI/Anthropic SDKs
- **Real-time Communication**: Socket.io
- **Notifications**: React Hot Toast
- **Markdown Rendering**: React Markdown

## Prerequisites

1. **Node.js** (v18 or higher)
2. **Kernel.com API Key** - Sign up at [kernel.com](https://kernel.com)
3. **OpenAI API Key** (optional but recommended) - Get from [OpenAI](https://platform.openai.com)
4. **Anthropic API Key** (optional) - Get from [Anthropic](https://console.anthropic.com)

## Installation

### Quick Setup (Recommended)

1. **Navigate to the project directory**:
   ```bash
   cd kernel-browser-poc
   ```

2. **Configure environment variables**:
   Edit `.env.local` and add your API keys:
   ```env
   KERNEL_API_KEY=your_kernel_api_key_here
   OPENAI_API_KEY=your_openai_api_key_here
   ANTHROPIC_API_KEY=your_anthropic_api_key_here
   NEXT_PUBLIC_WEBSOCKET_URL=http://localhost:3000
   ```

3. **Run the setup script** (from the parent directory):
   ```bash
   cd ..
   ./setup.sh
   ```

### Manual Setup

1. **Navigate to the project directory**:
   ```bash
   cd kernel-browser-poc
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure environment variables** (same as above)

4. **Start the development server**:
   ```bash
   npm run dev
   ```

5. **Open your browser**:
   Navigate to [http://localhost:3000](http://localhost:3000)

## Usage

### Basic Commands

The chat interface accepts natural language commands. Here are some examples:

- **Navigation**: "Go to google.com", "Navigate to https://example.com"
- **Interaction**: "Click the search button", "Type 'hello world' in the input field"
- **Information**: "Take a screenshot", "Extract all text from the page"
- **Movement**: "Scroll down", "Scroll up"
- **Advanced**: "Wait for the login form to appear"

### Command Examples

1. **Search Google**:
   ```
   Go to google.com
   Type "artificial intelligence news" in the search box
   Click the search button
   ```

2. **Take Screenshot**:
   ```
   Take a screenshot
   ```

3. **Extract Information**:
   ```
   Extract all text from the page
   ```

4. **Navigate and Interact**:
   ```
   Go to github.com
   Click on the sign in button
   ```

## Architecture

### Core Components

- **KernelClient** (`app/lib/kernel-client.ts`): Manages Kernel browser sessions and connections
- **BrowserAgent** (`app/lib/browser-agent.ts`): Executes browser actions using Playwright
- **AIProcessor** (`app/lib/ai-processor.ts`): Processes natural language commands using AI APIs
- **SessionManager** (`app/lib/session-manager.ts`): Handles session persistence and management

### UI Components

- **ChatInterface** (`app/components/ChatInterface.tsx`): Chat UI with message history and input
- **BrowserView** (`app/components/BrowserView.tsx`): Live browser iframe with controls

### API Routes

- **`/api/browser`**: Handles browser session creation and action execution
- **`/api/chat`**: Processes chat messages and converts them to browser actions

## Session Management

The application automatically:
- Creates new browser sessions when none exist
- Restores previous sessions on page reload
- Saves session data to `.sessions/` directory
- Maintains session state across browser restarts

## Error Handling

- **Network Errors**: Automatic retry with user feedback
- **Browser Connection Issues**: Graceful fallback with reload options
- **AI Processing Failures**: Falls back to regex-based command parsing
- **Session Failures**: Creates new sessions automatically

## Customization

### Adding New Commands

1. **Update AIProcessor** (`app/lib/ai-processor.ts`):
   - Add new action types to the system prompt
   - Extend the fallback processor for regex-based parsing

2. **Update BrowserAgent** (`app/lib/browser-agent.ts`):
   - Add new methods for custom browser actions

3. **Update API Route** (`app/api/browser/route.ts`):
   - Add new case statements for handling the action

### Styling

The app uses Tailwind CSS with a dark theme. Customize colors and styles in:
- `app/globals.css`: Global styles and custom CSS
- Component files: Tailwind classes for component-specific styling

## Troubleshooting

### Common Issues

1. **"Failed to initialize browser session"**:
   - Check your Kernel API key in `.env.local`
   - Verify your Kernel account has browser access enabled
   - Check network connectivity

2. **"AI processing failed"**:
   - Verify OpenAI/Anthropic API keys are correct
   - Check API rate limits and quotas
   - The app will fall back to regex-based parsing

3. **"Browser connection failed"**:
   - Try refreshing the page
   - Check browser console for detailed errors
   - Verify iframe permissions and CORS settings

4. **Session not persisting**:
   - Check if `.sessions/` directory is writable
   - Verify file system permissions
   - Clear `.sessions/` folder and restart if corrupted

### Debug Mode

Enable detailed logging by setting environment variable:
```bash
DEBUG=kernel:* npm run dev
```

## Development

### Project Structure

```
kernel-browser-poc/
├── app/
│   ├── api/                 # API routes
│   │   ├── browser/         # Browser session management
│   │   └── chat/           # Chat message processing
│   ├── components/         # React components
│   │   ├── ChatInterface.tsx
│   │   └── BrowserView.tsx
│   ├── lib/               # Core libraries
│   │   ├── kernel-client.ts
│   │   ├── browser-agent.ts
│   │   ├── ai-processor.ts
│   │   └── session-manager.ts
│   ├── globals.css        # Global styles
│   ├── layout.tsx         # Root layout
│   └── page.tsx          # Main page
├── .env.local            # Environment variables
├── .sessions/           # Session storage (auto-created)
└── package.json
```

### Adding Features

1. **New Browser Actions**: Extend `BrowserAgent` class
2. **UI Improvements**: Modify components in `app/components/`
3. **AI Enhancements**: Update `AIProcessor` with better prompts
4. **Session Features**: Extend `SessionManager` for advanced persistence

## License

This project is for demonstration purposes. Please check individual package licenses for production use.

## Support

For issues related to:
- **Kernel API**: Contact [Kernel Support](https://kernel.com/support)
- **OpenAI API**: Check [OpenAI Documentation](https://platform.openai.com/docs)
- **This POC**: Create an issue in the project repository

---

**Happy Browsing! 🚀**