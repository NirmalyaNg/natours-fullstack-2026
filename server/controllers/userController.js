const User = require('../models/userModel');
const AppError = require('../utils/appError');
const { getOne, getAll, createOne, updateOne, deleteOne } = require('./handlerFactory');
const multer = require('multer');
const sharp = require('sharp');

// Here we invoke multer and configure the storage destination
// We cannot use disk storage since we need to process the image
// const multerStorage = multer.diskStorage({
//   destination: (req, file, cb) => {
//     cb(null, 'public/images/users');
//   },
//   filename: (req, file, cb) => {
//     // user-userId-date.jpg
//     const extension = file.mimetype.split('/')[1];
//     const fileName = `user-${req.user._id}-${Date.now()}.${extension}`;
//     req.fileName = fileName;
//     cb(null, fileName);
//   },
// });

const multerStorage = multer.memoryStorage();

const multerFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new AppError('File is not an image', 400), false);
  }
};

const upload = multer({
  storage: multerStorage,
  fileFilter: multerFilter,
});

// Here we store the middleware which will handle the file upload
exports.uploadProfilePhoto = upload.single('photo');

// Multer will automatically store the image binary data in buffer and make it available in req.file.buffer
exports.resizeProfilePhoto = async (req, res, next) => {
  if (!req.file) return next();

  const fileName = `user-${req.user._id}-${Date.now()}.jpeg`;
  // Resize image -> Convert to jpg -> reduce quality -> save image
  await sharp(req.file.buffer)
    .resize(500, 500)
    .toFormat('jpeg')
    .jpeg({ quality: 90 })
    .toFile(`public/images/users/${fileName}`);
  req.fileName = fileName;
  next();
};

function filterUpdates(updates = {}, allowedUpdates = []) {
  const filteredUpdates = {};
  allowedUpdates.forEach((key) => {
    if (Object.hasOwn(updates, key)) {
      filteredUpdates[key] = updates[key];
    }
  });
  return filteredUpdates;
}

exports.updateMyProfile = async function (req, res, next) {
  if (req.body?.password || req.body?.passwordConfirm) {
    return next(new AppError('This route is not for updating passwords. Please use /updateMyPassword instead.', 400));
  }

  if (req.fileName) {
    req.body.photo = req.fileName;
  }
  const allowedUpdates = ['name', 'email', 'photo'];
  const filteredUpdates = filterUpdates(req.body || {}, allowedUpdates);
  if (Object.keys(filteredUpdates).length === 0) {
    return next(new AppError('No valid fields to update. You can update: name, email.', 400));
  }
  const updatedUser = await User.findByIdAndUpdate(req.user.id, filteredUpdates, {
    runValidators: true,
    returnDocument: 'after',
  });
  res.status(200).json({
    status: 'success',
    data: {
      user: updatedUser,
    },
  });
};

exports.deleteMe = async function (req, res, next) {
  const user = await User.findByIdAndUpdate(req.user.id, { isActive: false });
  if (!user) {
    return next(new AppError('User no longer exists.', 401));
  }
  res.clearCookie('refreshToken');
  res.status(204).send();
};

exports.getUser = getOne(User);
exports.getAllUsers = getAll(User);
exports.createUser = createOne(User);
exports.updateUser = updateOne(User);
exports.deleteUser = deleteOne(User);
