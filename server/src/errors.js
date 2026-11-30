// An error we expect and want the user to see, such as bad input or a
// missing order. It carries the HTTP status code to send back, and
// optionally a message for each form field that was wrong.
// Any other error is treated as a bug and the user only sees a generic 500.
export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}
