/**
 *  * LULUSAJA
  * Platform Persiapan CPNS
   * Version 1.0.0
    */

    const APP_CONFIG = {
      NAME: 'LulusAja',
        VERSION: '1.0.0',
          TITLE: 'LulusAja - Platform Belajar & Tryout CPNS',
            TIMEZONE: 'Asia/Jakarta'
            };


            /**
             * HALAMAN UTAMA WEBSITE
              */

              function doGet(e) {
  if(e && e.parameter && e.parameter.preview === 'gratis') {
    return HtmlService.createHtmlOutputFromFile('LatihanGratis')
      .setTitle('LulusAja | Latihan gratis CPNS, PPPK dan Sekolah')
      .addMetaTag('viewport','width=device-width, initial-scale=1');
  }
                if (e && e.parameter && (e.parameter.preview === 'peserta' || (e.parameter.state && (e.parameter.code || e.parameter.error) && laOauth_()))) {
                  return halamanLulusAjaV2_();
                }

                const template = HtmlService
                    .createTemplateFromFile('Index');

                      template.appName = APP_CONFIG.NAME;
                        template.appVersion = APP_CONFIG.VERSION;

                          return template
                              .evaluate()
                                  .setTitle(APP_CONFIG.TITLE)
                                      .addMetaTag(
                                            'viewport',
                                                  'width=device-width, initial-scale=1'
                                                      );

                                                      }


                                                      /**
                                                       * MENGHUBUNGKAN FILE HTML
                                                        */

                                                        function include_(filename) {

                                                          const allowedFiles = [
                                                              'Style',
                                                                  'Javascript'
                                                                    ];

                                                                      if (!allowedFiles.includes(filename)) {
                                                                          throw new Error('File tidak diizinkan.');
                                                                            }

                                                                              return HtmlService
                                                                                  .createHtmlOutputFromFile(filename)
                                                                                      .getContent();

                                                                                      }


                                                                                      /**
                                                                                       * INFORMASI PUBLIK WEBSITE
                                                                                        */

                                                                                        function getPublicConfig() {

                                                                                          return {
                                                                                              name: APP_CONFIG.NAME,
                                                                                                  version: APP_CONFIG.VERSION,
                                                                                                      title: APP_CONFIG.TITLE,
                                                                                                          timezone: APP_CONFIG.TIMEZONE
                                                                                                            };

                                                                                                            }


                                                                                                            /**
                                                                                                             * PEMERIKSAAN DATABASE INTERNAL
                                                                                                              */

                                                                                                              function checkDatabase_() {

                                                                                                                const db = getDatabase_();

                                                                                                                  const requiredSheets = [
                                                                                                                      'Users',
                                                                                                                          'Admins',
                                                                                                                              'Questions',
                                                                                                                                  'Packages',
                                                                                                                                      'PackageQuestions',
                                                                                                                                          'Exams',
                                                                                                                                              'Answers',
                                                                                                                                                  'Results',
                                                                                                                                                      'Rankings',
                                                                                                                                                          'Payments',
                                                                                                                                                              'Subscriptions',
                                                                                                                                                                  'Vouchers',
                                                                                                                                                                      'Settings',
                                                                                                                                                                          'ActivityLogs'
                                                                                                                                                                            ];

                                                                                                                                                                              const missingSheets = requiredSheets.filter(
                                                                                                                                                                                  name => !db.getSheetByName(name)
                                                                                                                                                                                    );

                                                                                                                                                                                      if (missingSheets.length > 0) {

                                                                                                                                                                                          throw new Error(
                                                                                                                                                                                                'Tab database tidak ditemukan: ' +
                                                                                                                                                                                                      missingSheets.join(', ')
                                                                                                                                                                                                          );

                                                                                                                                                                                                            }

                                                                                                                                                                                                              return {
                                                                                                                                                                                                                  connected: true,
                                                                                                                                                                                                                      totalTables: db.getSheets().length
                                                                                                                                                                                                                        };

                                                                                                                                                                                                                        }
