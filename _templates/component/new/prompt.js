module.exports = [
  {
    type: "input",
    name: "name",
    message: "What's it called?",
    validate: (value) => value.trim().length > 0 || "Component name is required",
  },
];
