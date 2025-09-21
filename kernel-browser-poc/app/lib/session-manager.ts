import { promises as fs } from 'fs';
import path from 'path';

export class SessionManager {
  private sessionsDir = path.join(process.cwd(), '.sessions');

  async init() {
    try {
      await fs.mkdir(this.sessionsDir, { recursive: true });
    } catch (error) {
      console.error('Failed to create sessions directory:', error);
    }
  }

  async saveSession(sessionId: string, data: any) {
    const filePath = path.join(this.sessionsDir, `${sessionId}.json`);
    await fs.writeFile(filePath, JSON.stringify(data, null, 2));
  }

  async loadSession(sessionId: string) {
    try {
      const filePath = path.join(this.sessionsDir, `${sessionId}.json`);
      const data = await fs.readFile(filePath, 'utf-8');
      return JSON.parse(data);
    } catch {
      return null;
    }
  }

  async listSessions() {
    try {
      const files = await fs.readdir(this.sessionsDir);
      return files.filter(f => f.endsWith('.json')).map(f => f.replace('.json', ''));
    } catch {
      return [];
    }
  }
}

