import dns from 'node:dns';
import mongoose from 'mongoose';

const FALLBACK_DNS_SERVERS = ['8.8.8.8', '1.1.1.1'];
const LOOPBACK_DNS_SERVERS = new Set(['127.0.0.1', '::1']);

const isSrvDnsError = (error) =>
  error?.syscall === 'querySrv' ||
  /querySrv\s+(ECONNREFUSED|ETIMEOUT|ESERVFAIL)/i.test(error?.message || '');

export const connectDB = async () => {
  const mongoUri = process.env.MONGO_URI;

  if (!mongoUri) {
    throw new Error('MONGO_URI is not defined in environment variables');
  }

  const isSrvUri = mongoUri.startsWith('mongodb+srv://');
  const currentServers = dns.getServers();

  if (
    isSrvUri &&
    (currentServers.length === 0 ||
      currentServers.every((server) => LOOPBACK_DNS_SERVERS.has(server)))
  ) {
    dns.setServers(FALLBACK_DNS_SERVERS);
  }

  try {
    const conn = await mongoose.connect(mongoUri);
    console.log(`MongoDB connected: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    if (isSrvUri && isSrvDnsError(error)) {
      dns.setServers(FALLBACK_DNS_SERVERS);
      const conn = await mongoose.connect(mongoUri);
      console.log(`MongoDB connected: ${conn.connection.host}`);
      return conn;
    }
    throw error;
  }
};

export default connectDB;
