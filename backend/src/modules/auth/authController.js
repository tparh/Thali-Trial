import { registerUser, loginUser, demoLoginUser, deleteUserAccount } from './authService.js';
import { successResponse } from '../../shared/utils/responseEnvelope.js';

export const register = async (req, res, next) => {
  try {
    const { name, email, password, role, phone } = req.body;
    const { user, token } = await registerUser({ name, email, password, role, phone });

    res.status(201).json(
      successResponse({
        data: { user, token },
        message: 'User registered successfully',
        meta: { requestId: req.id }
      })
    );
  } catch (err) {
    next(err);
  }
};

export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const { user, token } = await loginUser({ email, password });

    res.status(200).json(
      successResponse({
        data: { user, token },
        message: 'Logged in successfully',
        meta: { requestId: req.id }
      })
    );
  } catch (err) {
    next(err);
  }
};

export const demoLogin = async (req, res, next) => {
  try {
    const { email } = req.body;
    const { user, token } = await demoLoginUser({ email });

    res.status(200).json(
      successResponse({
        data: { user, token },
        message: 'Demo login successful',
        meta: { requestId: req.id }
      })
    );
  } catch (err) {
    next(err);
  }
};

export const deleteMe = async (req, res, next) => {
  try {
    const { password } = req.body;
    await deleteUserAccount(req.user._id, password);

    res.status(200).json(
      successResponse({
        data: { success: true },
        message: 'Account deleted successfully',
        meta: { requestId: req.id }
      })
    );
  } catch (err) {
    next(err);
  }
};

export const getMe = async (req, res, next) => {
  try {
    res.status(200).json(
      successResponse({
        data: { user: req.user },
        meta: { requestId: req.id }
      })
    );
  } catch (err) {
    next(err);
  }
};
