// The controller only deals with HTTP: it reads what it needs from the
// request, calls the service, and picks the success status code.
// It has no try/catch because Express 5 passes any thrown error to
// the error handler for us.
export function makeOrderController(service) {
  return {
    list(req, res) {
      res.json(service.list(req.query));
    },

    create(req, res) {
      res.status(201).json(service.create(req.body));
    },

    changeStatus(req, res) {
      // Only plain digits count as an id. Number() on its own would also
      // accept things like "0x10" (which it reads as 16).
      const id = /^\d+$/.test(req.params.id) ? Number(req.params.id) : NaN;
      // req.body is undefined when the request has no JSON body.
      res.json(service.changeStatus(id, req.body?.status));
    },
  };
}
