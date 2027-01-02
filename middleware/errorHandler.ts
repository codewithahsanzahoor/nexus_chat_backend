import { Request, Response, NextFunction } from 'express';

export const errorHandler = (err: any, req: Request, res: Response, next: NextFunction): void => {
  console.error(err);

  if (err.name === 'CastError') {
    res.status(400).json({ message: 'Invalid id' });
    return;
  }

  if (err.name === 'ValidationError') {
    const message = Object.values(err.errors || {})
      .map((e: any) => e.message)
      .join(', ') || 'Validation failed';
    res.status(400).json({ message });
    return;
  }

  res.status(500).json({ message: 'Something went wrong' });
};
