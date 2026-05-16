export class Logger {
    logs: string[] = [];

    info(msg: string, ...args: any[]) {
        this.log('INFO', msg, ...args);
    }

    warn(msg: string, ...args: any[]) {
        this.log('WARN', msg, ...args);
    }

    error(msg: string, ...args: any[]) {
        this.log('ERROR', msg, ...args);
    }

    private log(level: string, msg: string, ...args: any[]) {
        let serializedArgs = '';
        try {
            const replacer = (key: string, value: any) => {
                if (value instanceof Error) {
                    return { message: value.message, stack: value.stack, name: value.name };
                }
                return value;
            };
            serializedArgs = args.length ? JSON.stringify(args, replacer) : '';
        } catch (e) {
            serializedArgs = '[Unserializable Args]';
        }
        
        const timestamp = new Date().toISOString();
        const line = `[${level}] ${timestamp} ${msg} ${serializedArgs}`;
        
        if (level === 'ERROR') {
            console.error(line);
        } else if (level === 'WARN') {
            console.warn(line);
        } else {
            console.log(line);
        }
        
        this.logs.push(line);
        this.trim();
    }

    private trim() {
        if (this.logs.length > 200) {
            this.logs = this.logs.slice(-200);
        }
    }

    getLogs(limit?: number) {
        if (limit) {
            return this.logs.slice(-limit).join('\n');
        }
        return this.logs.join('\n');
    }
}

export const logger = new Logger();
