Page({
  data: { licenseOpen: false },
  toggleLicense() { this.setData({ licenseOpen: !this.data.licenseOpen }); }
});
