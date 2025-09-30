import {createLogger, format, transports} from 'winston';
import {fileURLToPath} from 'url';
import path from 'path';
import 'winston-daily-rotate-file';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const logDir = path.join(__dirname, 'logs');


if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir);
}

const transport = new transports.DailyRotateFile({
  filename: path.join(logDir, '%DATE%.log'),
  datePattern: 'YYYY-MM-DD',
  zippedArchive: false,
  maxFiles: '7d',
  maxSize: '1GB',
});

const logger = createLogger({
    level: 'info',
    format: format.combine(
        format.timestamp({format: 'YYYY-MM-DD HH:mm:ss'}),
        format.splat(),
        format.printf(info => {
            // Si le message est un objet, l'afficher en JSON formaté
            if (typeof info.message === 'object') {
                return `${info.timestamp} ${info.level}: ${JSON.stringify(info.message, null, 2)}`;
            }
            return `${info.timestamp} ${info.level}: ${info.message}`;
        })
    ),
    transports: [
        transport,
        new transports.Console({
            format: format.combine(
                format.colorize(),
                format.simple()
            )
        })
    ]
});

export default logger;