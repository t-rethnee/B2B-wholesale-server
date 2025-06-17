const admin = require('../firebase/firebaseAdmin');

const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).send({ message: 'Unauthorized - No token provided' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = await admin.auth().verifyIdToken(token);
    console.log(" Firebase decoded user:", decoded); //  This will print in terminal
    req.user = decoded;
    next();
  } catch (err) {
    console.error(" Token verification failed:", err.message);
    res.status(401).send({ message: 'Invalid token' });
  }
};

module.exports = verifyToken;
