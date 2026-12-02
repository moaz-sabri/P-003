export class AppError extends Error {
    constructor(code, message, options) {
        super(message ?? code, options);
        this.name = new.target.name;
        this.code = code;
    }
}
export class StorageError extends AppError { constructor(m, o) { super("storage", m, o); } }
export class ValidationError extends AppError { constructor(m, o) { super("validation", m, o); } }
export class NotFoundError extends AppError { constructor(m, o) { super("not_found", m, o); } }
/** A card already has a review log for that local date (enforced by a unique index). */
export class DuplicateReviewError extends AppError { constructor(m, o) { super("duplicate_review", m, o); } }
export class FieldValidationError extends ValidationError {
    /** fields: { fieldName: "required" | "tooLong" } */
    constructor(fields) { super("Invalid fields"); this.fields = fields; }
}
export class DuplicateCardError extends AppError {
    constructor(duplicates) { super("duplicate_card", "A similar card already exists"); this.duplicates = duplicates; }
}
export class NothingToReviewError extends AppError { constructor() { super("nothing_to_review", "No cards are eligible for review today"); } }
export class SessionExpiredError extends AppError { constructor() { super("session_expired", "The session belongs to a previous day"); } }
export class InvalidReviewError extends AppError { constructor(m) { super("invalid_review", m); } }
