Page({
  data: { licenseOpen: false, disclaimerOpen: false },
  toggleLicense() { this.setData({ licenseOpen: !this.data.licenseOpen }); },
  toggleDisclaimer() { this.setData({ disclaimerOpen: !this.data.disclaimerOpen }); }
});
