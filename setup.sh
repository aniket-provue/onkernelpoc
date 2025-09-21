#!/bin/bash

echo "🚀 Setting up Kernel Browser POC..."

# Check if we're in the right directory
if [ ! -d "kernel-browser-poc" ]; then
    echo "❌ kernel-browser-poc directory not found!"
    echo "Please run this script from the directory containing kernel-browser-poc/"
    exit 1
fi

# Navigate to the project directory
cd kernel-browser-poc

echo "📁 Working in: $(pwd)"

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js v18 or higher."
    exit 1
fi

# Check Node.js version
NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo "❌ Node.js version 18 or higher is required. Current version: $(node -v)"
    exit 1
fi

echo "✅ Node.js version: $(node -v)"

# Install dependencies
echo "📦 Installing dependencies..."
npm install

# Check if .env.local exists and has API keys
if [ ! -f ".env.local" ]; then
    echo "❌ .env.local file not found!"
    exit 1
fi

# Check for API keys
if grep -q "your_kernel_api_key_here" .env.local; then
    echo "⚠️  Please update your API keys in .env.local file:"
    echo "   - KERNEL_API_KEY: Get from https://kernel.com"
    echo "   - OPENAI_API_KEY: Get from https://platform.openai.com (optional)"
    echo "   - ANTHROPIC_API_KEY: Get from https://console.anthropic.com (optional)"
    echo ""
    echo "After updating the API keys, run: npm run dev"
    exit 1
fi

echo "✅ API keys configured"

# Build the project to check for errors
echo "🔨 Building project..."
npm run build

if [ $? -eq 0 ]; then
    echo "✅ Build successful!"
    echo ""
    echo "🎉 Setup complete! To start the development server:"
    echo "   cd kernel-browser-poc"
    echo "   npm run dev"
    echo ""
    echo "Then open http://localhost:3000 in your browser."
    echo ""
    echo "📖 Check README.md for usage instructions and troubleshooting."
else
    echo "❌ Build failed. Please check the errors above."
    exit 1
fi
